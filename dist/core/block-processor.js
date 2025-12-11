"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processHeight = processHeight;
// core/block-processor.js
const rpc_js_1 = require("../lib/rpc.js");
const log_js_1 = require("../lib/log.js");
const pools_js_1 = require("./pools.js");
const tokens_js_1 = require("./tokens.js");
const trades_js_1 = require("./trades.js");
const pool_state_js_1 = require("./pool_state.js");
const ohlcv_js_1 = require("./ohlcv.js");
const pg_notify_js_1 = require("../lib/pg_notify.js");
const fasttrack_listener_js_1 = require("../jobs/fasttrack-listener.js");
const db_js_1 = require("../lib/db.js");
const redis_pubsub_js_1 = require("../lib/redis-pubsub.js");
const parse_js_1 = require("./parse.js");
const timing_js_1 = require("./timing.js");
// price helpers
const prices_js_1 = require("./prices.js");
// Start fast-track ONCE
(0, fasttrack_listener_js_1.startFasttrackListener)();
const FACTORY_ADDR = process.env.FACTORY_ADDR || '';
const ROUTER_ADDR = process.env.ROUTER_ADDR || null;
const BLOCK_PROC_CONCURRENCY = Number(process.env.BLOCK_PROC_CONCURRENCY || 12);
const MAX_PENDING_TASKS = Number(process.env.BLOCK_PROC_MAX_TASKS || 5000);
async function runWithConcurrency(tasks, limit, T, labelPrefix) {
    const results = [];
    let i = 0;
    const workers = Array(Math.min(limit, tasks.length)).fill(0).map(async () => {
        while (true) {
            const idx = i++;
            if (idx >= tasks.length)
                break;
            const label = `${labelPrefix}#${idx}`;
            results[idx] = await T.track(label, tasks[idx]);
        }
    });
    await Promise.all(workers);
    return results;
}
// caches
const poolsByContract = new Map(); // pairContract -> pool row
const metaFetched = new Set();
async function getPoolCached(pairContract) {
    if (!pairContract)
        return null;
    const c = poolsByContract.get(pairContract);
    if (c)
        return c;
    const p = await (0, pools_js_1.poolWithTokens)(pairContract);
    if (p)
        poolsByContract.set(pairContract, p);
    return p;
}
function rememberMeta(denom, lowPrioTasks) {
    if (!denom || metaFetched.has(denom))
        return;
    metaFetched.add(denom);
    lowPrioTasks.push(() => (0, tokens_js_1.setTokenMetaFromLCD)(denom));
}
async function processHeight(h) {
    const T = new timing_js_1.BlockTimer(h, log_js_1.debug);
    (0, log_js_1.info)('PROCESS BLOCK →', h);
    T.mark('rpc');
    const [blkJson, resJson] = await Promise.all([(0, rpc_js_1.getBlock)(h), (0, rpc_js_1.getBlockResults)(h)]);
    T.endMark('rpc');
    T.mark('unwrap');
    const blk = (0, rpc_js_1.unwrapBlock)(blkJson);
    const res = (0, rpc_js_1.unwrapBlockResults)(resJson);
    T.endMark('unwrap');
    if (!blk || !blk.header)
        throw new Error('block: missing header');
    const txs = blk.txs || [];
    const hashes = txs.map(parse_js_1.sha256hex);
    const txResults = res.txs_results || [];
    const timestamp = blk.header.time;
    const poolTasks = []; // phase 1: create_pair → ensure pools exist
    const tasks = []; // phase 2: swaps/liquidity/etc
    const lowPrioTasks = [];
    const prefetchSet = new Set();
    let nCreatePair = 0, nSwap = 0, nLiq = 0;
    T.mark('scan');
    const N = Math.max(txResults.length, hashes.length);
    for (let i = 0; i < N; i++) {
        const txr = txResults[i] || { events: [] };
        const tx_hash = hashes[i] || null;
        const wasms = (0, parse_js_1.byType)(txr.events, 'wasm');
        const insts = (0, parse_js_1.byType)(txr.events, 'instantiate');
        const executes = (0, parse_js_1.byType)(txr.events, 'execute');
        const msgs = (0, parse_js_1.byType)(txr.events, 'message');
        const msgSenderByIndex = (0, parse_js_1.buildMsgSenderMap)(msgs);
        // create_pair
        const cps = (0, parse_js_1.wasmByAction)(wasms, 'create_pair');
        for (const cp of cps) {
            if ((cp.m.get('_contract_address') || '').trim() !== FACTORY_ADDR)
                continue;
            nCreatePair++;
            const pairType = String(cp.m.get('pair_type') || 'xyk');
            const { base, quote } = (0, parse_js_1.normalizePair)(cp.m.get('pair'));
            const reg = wasms.find(w => w.m.get('action') === 'register' && w.m.get('_contract_address') === FACTORY_ADDR);
            const poolAddr = reg?.m.get('pair_contract_addr') || insts.at(-1)?.m.get('_contract_address');
            if (!poolAddr) {
                (0, log_js_1.warn)('create_pair: could not find pool addr');
                continue;
            }
            const signer = msgSenderByIndex.get(Number(cp.m.get('msg_index'))) || null;
            poolTasks.push(async () => {
                await (0, pools_js_1.upsertPool)({
                    pairContract: poolAddr, baseDenom: base, quoteDenom: quote, pairType,
                    createdAt: timestamp, height: h, txHash: tx_hash, signer
                });
                // refresh cache
                const p = await (0, pools_js_1.poolWithTokens)(poolAddr);
                if (p)
                    poolsByContract.set(poolAddr, p);
                // notify
                if (p) {
                    await (0, pg_notify_js_1.pgNotify)('pair_created', {
                        pool_id: p.pool_id,
                        pair_contract: poolAddr,
                        base_denom: p.base_denom,
                        quote_denom: p.quote_denom,
                        base_token_id: p.base_id,
                        quote_token_id: p.quote_id,
                        is_uzig_quote: p.is_uzig_quote === true
                    });
                    (0, log_js_1.debug)('[notify] pair_created', poolAddr);
                }
            });
            rememberMeta(base, lowPrioTasks);
            rememberMeta(quote, lowPrioTasks);
        }
        // swaps
        const swaps = (0, parse_js_1.wasmByAction)(wasms, 'swap');
        for (let idx = 0; idx < swaps.length; idx++) {
            const s = swaps[idx];
            const pairContract = s.m.get('_contract_address');
            if (!pairContract)
                continue;
            nSwap++;
            prefetchSet.add(pairContract);
            const offer = s.m.get('offer_asset') || s.m.get('offer_asset_denom');
            const ask = s.m.get('ask_asset') || s.m.get('ask_asset_denom');
            const offerAmt = (0, parse_js_1.digitsOrNull)(s.m.get('offer_amount'));
            const askAmt = (0, parse_js_1.digitsOrNull)(s.m.get('ask_amount'));
            const retAmt = (0, parse_js_1.digitsOrNull)(s.m.get('return_amount'));
            let res1d = s.m.get('reserve_asset1_denom') || s.m.get('asset1_denom') || null;
            let res1a = (0, parse_js_1.digitsOrNull)(s.m.get('reserve_asset1_amount') || s.m.get('asset1_amount'));
            let res2d = s.m.get('reserve_asset2_denom') || s.m.get('asset2_denom') || null;
            let res2a = (0, parse_js_1.digitsOrNull)(s.m.get('reserve_asset2_amount') || s.m.get('asset2_amount'));
            const reservesStr = s.m.get('reserves');
            if ((!res1d || !res1a || !res2d || !res2a) && reservesStr) {
                const kv = (0, parse_js_1.parseReservesKV)(reservesStr);
                if (kv?.[0]) {
                    res1d = res1d ?? kv[0].denom;
                    res1a = res1a ?? (0, parse_js_1.digitsOrNull)(kv[0].amount_base);
                }
                if (kv?.[1]) {
                    res2d = res2d ?? kv[1].denom;
                    res2a = res2a ?? (0, parse_js_1.digitsOrNull)(kv[1].amount_base);
                }
            }
            const msgIndex = Number(s.m.get('msg_index') ?? idx);
            const signerEOA = msgSenderByIndex.get(msgIndex) || null;
            const poolSwapSender = s.m.get('sender') || null;
            const routerExec = !!ROUTER_ADDR && executes.some(e => e.m.get('_contract_address') === ROUTER_ADDR && Number(e.m.get('msg_index') || -1) === msgIndex);
            const isRouter = !!(ROUTER_ADDR && (poolSwapSender === ROUTER_ADDR || routerExec));
            tasks.push(async () => {
                const pool = await getPoolCached(pairContract);
                if (!pool) {
                    (0, log_js_1.warn)(`[swap] unknown pool ${pairContract}`);
                    return;
                }
                // :lock: dedupe: skip if this trade already exists (restart-safe)
                if (await (0, trades_js_1.tradeExists)(pool.pool_id, tx_hash, msgIndex)) {
                    (0, log_js_1.debug)('[swap] duplicate trade, skipping', {
                        pool_id: pool.pool_id,
                        tx_hash,
                        msg_index: msgIndex,
                    });
                    return;
                }
                const direction = (0, parse_js_1.classifyDirection)(offer, pool.quote_denom);
                await (0, trades_js_1.insertTrade)({
                    pool_id: pool.pool_id, pair_contract: pairContract,
                    action: 'swap', direction,
                    offer_asset_denom: offer, offer_amount_base: offerAmt,
                    ask_asset_denom: ask, ask_amount_base: askAmt,
                    return_amount_base: retAmt, is_router: isRouter,
                    reserve_asset1_denom: res1d, reserve_asset1_amount_base: res1a,
                    reserve_asset2_denom: res2d, reserve_asset2_amount_base: res2a,
                    height: h, tx_hash, signer: signerEOA, msg_index: msgIndex, created_at: timestamp
                });
                await (0, pool_state_js_1.upsertPoolState)(pool.pool_id, pool.base_denom, pool.quote_denom, res1d, res1a, res2d, res2a);
                // ------------------------------------------------------------------
                // LIVE PRICE + OHLCV (only for UZIG-quoted pools with valid reserves)
                // Also compute human amounts for WS payload.
                // ------------------------------------------------------------------
                let tradePrice = null;
                let tradeVolZig = null;
                let offerAmount = null;
                let askAmount = null;
                let returnAmount = null;
                if (pool.is_uzig_quote) {
                    try {
                        const { rows: rExp } = await db_js_1.DB.query('SELECT exponent AS exp FROM tokens WHERE token_id = $1', [pool.base_id]);
                        const baseExpRaw = rExp?.[0]?.exp;
                        if (baseExpRaw == null) {
                            (0, log_js_1.debug)('[price/skip] meta not ready for base token', {
                                token_id: pool.base_id,
                                denom: pool.base_denom,
                            });
                        }
                        else {
                            const baseExp = Number(baseExpRaw);
                            // Figure out which reserve is base and which is quote (uzig)
                            let RbRaw = null; // base token raw amount
                            let RqRaw = null; // uzig raw amount
                            if (res1d === pool.base_denom && res2d === pool.quote_denom) {
                                RbRaw = res1a;
                                RqRaw = res2a;
                            }
                            else if (res2d === pool.base_denom && res1d === pool.quote_denom) {
                                RbRaw = res2a;
                                RqRaw = res1a;
                            }
                            if (RbRaw == null || RqRaw == null) {
                                (0, log_js_1.debug)('[price/skip] cannot map reserves to base/quote', {
                                    pool: pool.pool_id,
                                    base_denom: pool.base_denom,
                                    quote_denom: pool.quote_denom,
                                    res1d, res2d,
                                });
                            }
                            else {
                                const Rb = Number(RbRaw || 0);
                                const Rq = Number(RqRaw || 0);
                                if (!(Rb > 0) || !(Rq > 0)) {
                                    (0, log_js_1.debug)('[price/skip] non-positive reserves', { Rb, Rq });
                                }
                                else {
                                    // Both base + uzig are in minimal units; baseExp / 6 define human units
                                    // price(base in ZIG) = (Rq / 10^6) / (Rb / 10^baseExp)
                                    const price = (Rq / 1e6) /
                                        (Rb / Math.pow(10, baseExp));
                                    if (price != null && Number.isFinite(price) && price > 0) {
                                        const quoteRaw = (offer === pool.quote_denom)
                                            ? Number(offerAmt || 0)
                                            : Number(retAmt || 0);
                                        const volZig = quoteRaw / 1e6; // UZIG always has 6 decimals
                                        const bucket = new Date(Math.floor(new Date(timestamp).getTime() / 60000) * 60000);
                                        await (0, ohlcv_js_1.upsertOHLCV1m)({
                                            pool_id: pool.pool_id,
                                            bucket_start: bucket,
                                            price,
                                            vol_zig: volZig,
                                            trade_inc: 1,
                                        });
                                        await (0, prices_js_1.upsertPrice)(pool.base_id, pool.pool_id, price, true);
                                        tradePrice = price;
                                        tradeVolZig = volZig;
                                        // -------- human amounts for WS ----------
                                        const toHuman = (denom, baseAmount) => {
                                            if (baseAmount == null)
                                                return null;
                                            const n = Number(baseAmount);
                                            if (!Number.isFinite(n))
                                                return null;
                                            if (denom === pool.quote_denom)
                                                return n / 1e6;
                                            if (denom === pool.base_denom)
                                                return n / Math.pow(10, baseExp);
                                            return null;
                                        };
                                        // return denom depends on which side is quote
                                        let returnDenom = null;
                                        if (offer === pool.quote_denom) {
                                            // user offered ZIG → got base
                                            returnDenom = pool.base_denom;
                                        }
                                        else if (offer === pool.base_denom) {
                                            // user offered base → got ZIG
                                            returnDenom = pool.quote_denom;
                                        }
                                        offerAmount = toHuman(offer, offerAmt);
                                        askAmount = toHuman(ask, askAmt);
                                        returnAmount = toHuman(returnDenom, retAmt);
                                    }
                                }
                            }
                        }
                    }
                    catch (e) {
                        (0, log_js_1.warn)('[swap price/event_reserves]', pairContract, e.message);
                    }
                }
                // ------------------------------------------------------------------
                // ALWAYS publish a trade event to Redis/WS for any swap we index.
                // Now includes tx + amounts.
                // ------------------------------------------------------------------
                try {
                    console.log("passing tx hash and other stuff ot websocket",tx_hash, offer, ask);
                    console.log("passing tx hash and other stuff ot websocket",db_js_1.tx_hash, offer, ask);
                    
                    await (0, redis_pubsub_js_1.publishTrade)({
                        pool_id: pool.pool_id,
                        token_id: pool.base_id,
                        ts: timestamp,
                        price: tradePrice,
                        vol_zig: tradeVolZig ?? 0,
                        trade_inc: 1,
                        liquidity_zig: null,
                        // extra metadata for WS
                        tx_hash,
                        pair_contract: pairContract,
                        signer: signerEOA,
                        direction,
                        is_router: isRouter,
                        // denoms
                        offer_denom: offer,
                        ask_denom: ask,
                        // base (raw) amounts
                        offer_amount_base: offerAmt,
                        ask_amount_base: askAmt,
                        return_amount_base: retAmt,
                        // human amounts (if we could compute them)
                        offer_amount: offerAmount,
                        ask_amount: askAmount,
                        return_amount: returnAmount,
                    });
                }
                catch (e) {
                    (0, log_js_1.warn)('[swap publishTrade]', pairContract, e.message);
                }
            });
        }
        // ─────────────────────────────────────────────────────────────────────
        // liquidity (provide/withdraw)  ← fixed for withdraw
        // ─────────────────────────────────────────────────────────────────────
        const provides = (0, parse_js_1.wasmByAction)(wasms, 'provide_liquidity');
        const withdraws = (0, parse_js_1.wasmByAction)(wasms, 'withdraw_liquidity');
        const liqs = [...provides, ...withdraws];
        for (let li = 0; li < liqs.length; li++) {
            const le = liqs[li];
            const pairContract = le.m.get('_contract_address');
            if (!pairContract)
                continue;
            nLiq++;
            prefetchSet.add(pairContract);
            const isProvide = (le.m.get('action') === 'provide_liquidity');
            const action = isProvide ? 'provide' : 'withdraw';
            // reserves (explicit if present)
            let res1d = le.m.get('reserve_asset1_denom') || null;
            let res1a = (0, parse_js_1.digitsOrNull)(le.m.get('reserve_asset1_amount'));
            let res2d = le.m.get('reserve_asset2_denom') || null;
            let res2a = (0, parse_js_1.digitsOrNull)(le.m.get('reserve_asset2_amount'));
            // prefer event assets: provide → assets, withdraw → refund_assets
            const assetsStr = isProvide ? le.m.get('assets') : le.m.get('refund_assets');
            if ((!res1d || !res1a || !res2d || !res2a) && assetsStr) {
                const parsed = (0, parse_js_1.parseAssetsList)(assetsStr);
                if (parsed?.a1) {
                    res1d = res1d ?? parsed.a1.denom;
                    res1a = res1a ?? (0, parse_js_1.digitsOrNull)(parsed.a1.amount_base);
                }
                if (parsed?.a2) {
                    res2d = res2d ?? parsed.a2.denom;
                    res2a = res2a ?? (0, parse_js_1.digitsOrNull)(parsed.a2.amount_base);
                }
            }
            // final fallback: reserves blob if any
            const reservesStrLiq = le.m.get('reserves');
            if ((!res1d || !res1a || !res2d || !res2a) && reservesStrLiq) {
                const kv = (0, parse_js_1.parseReservesKV)(reservesStrLiq);
                if (kv?.[0]) {
                    res1d = res1d ?? kv[0].denom;
                    res1a = res1a ?? (0, parse_js_1.digitsOrNull)(kv[0].amount_base);
                }
                if (kv?.[1]) {
                    res2d = res2d ?? kv[1].denom;
                    res2a = res2a ?? (0, parse_js_1.digitsOrNull)(kv[1].amount_base);
                }
            }
            // shares:
            // provide:  share
            // withdraw: withdrawn_share | withdraw_share | liquidity | burn_share | burnt_share | share
            const shareBase = (0, parse_js_1.digitsOrNull)(isProvide
                ? (le.m.get('share'))
                : (le.m.get('withdrawn_share') || le.m.get('withdraw_share') ||
                    le.m.get('liquidity') || le.m.get('burn_share') ||
                    le.m.get('burnt_share') || le.m.get('share')));
            const msgIndex = Number(le.m.get('msg_index') ?? li);
            const signerEOA = msgSenderByIndex.get(msgIndex) || null;
            tasks.push(async () => {
                const pool = await getPoolCached(pairContract);
                if (!pool)
                    return;
                await (0, trades_js_1.insertTrade)({
                    pool_id: pool.pool_id, pair_contract: pairContract,
                    action, direction: action,
                    offer_asset_denom: null, offer_amount_base: null,
                    ask_asset_denom: null, ask_amount_base: null,
                    return_amount_base: shareBase,
                    is_router: false,
                    reserve_asset1_denom: res1d, reserve_asset1_amount_base: res1a,
                    reserve_asset2_denom: res2d, reserve_asset2_amount_base: res2a,
                    height: h, tx_hash, signer: signerEOA, msg_index: msgIndex, created_at: timestamp
                });
                // live price (no OHLCV on liq)
                if (pool.is_uzig_quote) {
                    try {
                        const { rows: rExp } = await db_js_1.DB.query('SELECT exponent AS exp FROM tokens WHERE token_id = $1', [pool.base_id]);
                        const baseExp = rExp?.[0]?.exp;
                        if (baseExp == null) {
                            (0, log_js_1.debug)('[price/skip] meta not ready for base token', { token_id: pool.base_id, denom: pool.base_denom });
                            return;
                        }
                        const reserves = await (0, prices_js_1.fetchPoolReserves)(pairContract);
                        const price = (0, prices_js_1.priceFromReserves_UZIGQuote)({ base_denom: pool.base_denom, base_exp: Number(baseExp) }, reserves);
                        if (price != null && Number.isFinite(price) && price > 0) {
                            await (0, prices_js_1.upsertPrice)(pool.base_id, pool.pool_id, price, true);
                        }
                    }
                    catch (e) {
                        (0, log_js_1.warn)('[liq price/lcd]', pairContract, e.message);
                    }
                }
            });
        }
        if (tasks.length >= MAX_PENDING_TASKS) {
            T.count('flushes');
            await runWithConcurrency(tasks.splice(0), BLOCK_PROC_CONCURRENCY, T, 'core');
        }
    }
    T.endMark('scan');
    // PHASE 1: ensure pools exist
    if (poolTasks.length > 0) {
        await runWithConcurrency(poolTasks, BLOCK_PROC_CONCURRENCY, T, 'pools');
    }
    // Prefetch pools after creation
    T.mark('prefetch');
    if (prefetchSet.size > 0) {
        await runWithConcurrency(Array.from(prefetchSet, (pc) => async () => {
            if (!poolsByContract.has(pc)) {
                const p = await (0, pools_js_1.poolWithTokens)(pc);
                if (p)
                    poolsByContract.set(pc, p);
            }
        }), Math.min(BLOCK_PROC_CONCURRENCY, 24), T, 'prefetch');
    }
    T.endMark('prefetch');
    // PHASE 2
    T.mark('core_tasks');
    if (tasks.length)
        await runWithConcurrency(tasks, BLOCK_PROC_CONCURRENCY, T, 'core');
    T.endMark('core_tasks');
    // low priority (LCD metadata)
    T.mark('lowprio');
    if (lowPrioTasks.length)
        await runWithConcurrency(lowPrioTasks, Math.min(4, BLOCK_PROC_CONCURRENCY), T, 'meta');
    T.endMark('lowprio');
    // counters
    T.count('create_pair', nCreatePair);
    T.count('swaps', nSwap);
    T.count('liquidity', nLiq);
    const S = T.summary();
    (0, log_js_1.debug)(`[block ${h}] metrics`, JSON.stringify(S));
    (0, log_js_1.info)('done height', h, `(+${nSwap} swaps, ${nLiq} liq)`, `${S.total_ms} ms`);
}

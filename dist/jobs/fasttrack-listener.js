"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startFasttrackListener = startFasttrackListener;
// jobs/fasttrack-listener.js
const db_js_1 = require("../lib/db.js");
const log_js_1 = require("../lib/log.js");
const pg_notify_js_1 = require("../lib/pg_notify.js");
const meta_refresher_js_1 = require("./meta-refresher.js");
const holders_refresher_js_1 = require("./holders-refresher.js");
const token_security_js_1 = require("./token-security.js");
const matrix_rollups_js_1 = require("./matrix-rollups.js");
// ➕ price & ohlcv helpers
const prices_js_1 = require("../core/prices.js");
const ohlcv_js_1 = require("../core/ohlcv.js");
const redis_pubsub_js_1 = require("../lib/redis-pubsub.js");
/**
 * Helper to load pool+tokens by pair_contract (or pool_id in payload)
 */
async function loadPoolContext(payload) {
    if (!payload)
        return null;
    const by = payload.pool_id ? { col: 'p.pool_id', val: payload.pool_id }
        : payload.pair_contract ? { col: 'p.pair_contract', val: payload.pair_contract }
            : null;
    if (!by)
        return null;
    const { rows } = await (0, db_js_1.queryRetry)(`
    SELECT
      p.pool_id, p.pair_contract, p.is_uzig_quote, p.created_at,
      p.base_token_id, b.denom AS base_denom, b.exponent AS base_exp,
      p.quote_token_id, q.denom AS quote_denom, q.exponent AS quote_exp
    FROM pools p
    JOIN tokens b ON b.token_id=p.base_token_id
    JOIN tokens q ON q.token_id=p.quote_token_id
    WHERE ${by.col} = $1
  `, [by.val]);
    return rows[0] || null;
}
async function holdersCount(tokenId) {
    const { rows } = await (0, db_js_1.queryRetry)(`SELECT holders_count::BIGINT AS c
     FROM token_holders_stats
     WHERE token_id=$1`, [tokenId]);
    return Number(rows?.[0]?.c || 0);
}
// minute-floor helper
function minuteFloor(d) {
    const t = new Date(d instanceof Date ? d : new Date(d));
    t.setSeconds(0, 0);
    return t;
}
const sleep = (ms) => new Promise(res => setTimeout(res, ms));
/**
 * Try to seed initial price + OHLCV from the FIRST provide_liquidity trade
 * for this pool. Falls back to LCD reserves if needed.
 */
async function seedInitialFromFirstProvide(ctx) {
    // Only meaningful for UZIG-quoted pools
    if (ctx.quote_denom !== 'uzig') {
        (0, log_js_1.debug)('[fasttrack/init skip] non-uzig quote, ctx.quote_denom=', ctx.quote_denom);
        return;
    }
    // 1) try to read exponents from ctx; fallback to DB if missing.
    let baseExp = ctx.base_exp;
    if (baseExp == null) {
        const { rows: rB } = await (0, db_js_1.queryRetry)('SELECT exponent AS exp FROM tokens WHERE token_id = $1', [ctx.base_token_id]);
        baseExp = rB?.[0]?.exp;
    }
    if (baseExp == null) {
        (0, log_js_1.debug)('[fasttrack/init skip] base exponent missing', {
            pool_id: ctx.pool_id,
            base_token_id: ctx.base_token_id,
            denom: ctx.base_denom,
        });
        return;
    }
    // for uzig we know exponent 6, but also use DB value if present
    const quoteExp = ctx.quote_exp != null ? ctx.quote_exp : 6;
    // 2) fetch the FIRST provide_liquidity trade for this pool
    const { rows: trows } = await (0, db_js_1.queryRetry)(`
    SELECT
      reserve_asset1_denom,
      reserve_asset1_amount_base,
      reserve_asset2_denom,
      reserve_asset2_amount_base,
      created_at
    FROM trades
    WHERE pool_id = $1
      AND action   = 'provide'
    ORDER BY height ASC, msg_index ASC
    LIMIT 1
    `, [ctx.pool_id]);
    const t = trows[0];
    if (!t) {
        (0, log_js_1.debug)('[fasttrack/init] no provide_liquidity trade yet, falling back to LCD reserves', {
            pool_id: ctx.pool_id,
        });
        await seedInitialFromLCD(ctx, Number(baseExp));
        return;
    }
    const d1 = t.reserve_asset1_denom;
    const d2 = t.reserve_asset2_denom;
    const a1Raw = Number(t.reserve_asset1_amount_base || 0);
    const a2Raw = Number(t.reserve_asset2_amount_base || 0);
    let RbRaw = null; // base raw
    let RqRaw = null; // quote raw (uzig)
    if (d1 === ctx.base_denom && d2 === ctx.quote_denom) {
        RbRaw = a1Raw;
        RqRaw = a2Raw;
    }
    else if (d2 === ctx.base_denom && d1 === ctx.quote_denom) {
        RbRaw = a2Raw;
        RqRaw = a1Raw;
    }
    else {
        (0, log_js_1.debug)('[fasttrack/init] cannot map provide reserves to base/quote, falling back to LCD', {
            pool_id: ctx.pool_id,
            base: ctx.base_denom,
            quote: ctx.quote_denom,
            d1,
            d2,
        });
        await seedInitialFromLCD(ctx, Number(baseExp));
        return;
    }
    if (!(RbRaw > 0) || !(RqRaw > 0)) {
        (0, log_js_1.debug)('[fasttrack/init] non-positive provide reserves, falling back to LCD', {
            pool_id: ctx.pool_id,
            RbRaw,
            RqRaw,
        });
        await seedInitialFromLCD(ctx, Number(baseExp));
        return;
    }
    const be = Number(baseExp);
    const qe = Number(quoteExp ?? 6);
    const baseHuman = RbRaw / Math.pow(10, be);
    const quoteHuman = RqRaw / Math.pow(10, qe);
    if (!(baseHuman > 0) || !(quoteHuman > 0)) {
        (0, log_js_1.debug)('[fasttrack/init] non-positive human reserves, falling back to LCD', {
            pool_id: ctx.pool_id,
            baseHuman,
            quoteHuman,
        });
        await seedInitialFromLCD(ctx, be);
        return;
    }
    const price = quoteHuman / baseHuman;
    if (!(price > 0) || !Number.isFinite(price)) {
        (0, log_js_1.debug)('[fasttrack/init] computed non-finite price from provide, falling back to LCD', {
            pool_id: ctx.pool_id,
            price,
        });
        await seedInitialFromLCD(ctx, be);
        return;
    }
    // 3) Seed price + OHLCV
    await (0, prices_js_1.upsertPrice)(ctx.base_token_id, ctx.pool_id, price, true);
    (0, log_js_1.debug)('[fasttrack/init-price/provide]', ctx.pair_contract, ctx.base_denom, 'px_zig=', price);
    // Seed OHLCV at minute of provide.created_at (not pair_created timestamp)
    const bucket = minuteFloor(t.created_at);
    await (0, ohlcv_js_1.upsertOHLCV1m)({
        pool_id: ctx.pool_id,
        bucket_start: bucket,
        price,
        vol_zig: 0, // no trading volume for initial liquidity
        trade_inc: 0, // zero trades counted in this seed candle
    });
    await (0, redis_pubsub_js_1.publishTrade)({
        pool_id: ctx.pool_id,
        token_id: ctx.base_token_id,
        ts: bucket.toISOString(),
        price,
        vol_zig: 0,
        trade_inc: 0,
        liquidity_zig: null,
    });
    (0, log_js_1.debug)('[fasttrack/init-ohlcv/provide]', {
        pool_id: ctx.pool_id,
        bucket: bucket.toISOString(),
        price,
    });
}
/**
 * Fallback: seed initial price & OHLCV from LCD pool query
 * (previous behavior), only used when first provide trade isn't usable.
 */
async function seedInitialFromLCD(ctx, baseExp) {
    try {
        if (ctx.quote_denom !== 'uzig')
            return;
        const reserves = await (0, prices_js_1.fetchPoolReserves)(ctx.pair_contract);
        const price = (0, prices_js_1.priceFromReserves_UZIGQuote)({ base_denom: ctx.base_denom, base_exp: Number(baseExp) }, reserves);
        if (!price || !Number.isFinite(price) || !(price > 0)) {
            (0, log_js_1.debug)('[fasttrack/init-ohlcv/LCD skip] reserves not ready/non-positive', {
                pool_id: ctx.pool_id,
            });
            return;
        }
        await (0, prices_js_1.upsertPrice)(ctx.base_token_id, ctx.pool_id, price, true);
        (0, log_js_1.debug)('[fasttrack/init-price/LCD]', ctx.pair_contract, ctx.base_denom, 'px_zig=', price);
        const bucket = minuteFloor(ctx.created_at);
        await (0, ohlcv_js_1.upsertOHLCV1m)({
            pool_id: ctx.pool_id,
            bucket_start: bucket,
            price,
            vol_zig: 0,
            trade_inc: 0,
        });
        await (0, redis_pubsub_js_1.publishTrade)({
            pool_id: ctx.pool_id,
            token_id: ctx.base_token_id,
            ts: bucket.toISOString(),
            price,
            vol_zig: 0,
            trade_inc: 0,
            liquidity_zig: null,
        });
        (0, log_js_1.debug)('[fasttrack/init-ohlcv/LCD]', {
            pool_id: ctx.pool_id,
            bucket: bucket.toISOString(),
            price,
        });
    }
    catch (e) {
        (0, log_js_1.warn)('[fasttrack/init-ohlcv/LCD]', e.message);
    }
}
function startFasttrackListener() {
    // 1) listen for NOTIFY pair_created
    (0, pg_notify_js_1.pgListen)('pair_created', async (payload) => {
        let attempts = 0;
        const maxAttempts = 3;
        while (attempts < maxAttempts) {
            attempts++;
            try {
                const ctx = await loadPoolContext(payload);
                if (!ctx)
                    return (0, log_js_1.warn)('[fasttrack] no context for payload', payload);
                (0, log_js_1.info)('[fasttrack] pair_created received', {
                    pool_id: ctx.pool_id,
                    pair: ctx.pair_contract,
                    base: ctx.base_denom,
                    quote: ctx.quote_denom
                });
                // 2) metadata (both legs, in parallel; errors tolerated)
                await Promise.allSettled([
                    (0, meta_refresher_js_1.refreshMetaOnce)(ctx.base_denom),
                    (0, meta_refresher_js_1.refreshMetaOnce)(ctx.quote_denom),
                ]);
                // 3) holders for base token (and optionally quote if non-uzig)
                await Promise.allSettled([
                    (0, holders_refresher_js_1.refreshHoldersOnce)(ctx.base_token_id, ctx.base_denom),
                    (ctx.quote_denom !== 'uzig')
                        ? (0, holders_refresher_js_1.refreshHoldersOnce)(ctx.quote_token_id, ctx.quote_denom)
                        : Promise.resolve(),
                ]);
                // log current counts
                const baseHC = await holdersCount(ctx.base_token_id);
                const quoteHC = (ctx.quote_denom !== 'uzig') ? await holdersCount(ctx.quote_token_id) : 0;
                (0, log_js_1.debug)('[fasttrack] holders counts', { base: baseHC, quote: quoteHC });
                // optional retry if zero
                if (baseHC === 0) {
                    (0, log_js_1.debug)('[fasttrack] base holders 0, retrying once…', ctx.base_denom);
                    await (0, holders_refresher_js_1.refreshHoldersOnce)(ctx.base_token_id, ctx.base_denom);
                }
                if (ctx.quote_denom !== 'uzig' && quoteHC === 0) {
                    (0, log_js_1.debug)('[fasttrack] quote holders 0, retrying once…', ctx.quote_denom);
                    await (0, holders_refresher_js_1.refreshHoldersOnce)(ctx.quote_token_id, ctx.quote_denom);
                }
                // 4) security scan (base + maybe quote)
                await Promise.allSettled([
                    (0, token_security_js_1.scanTokenOnce)(ctx.base_token_id, ctx.base_denom),
                    (ctx.quote_denom !== 'uzig')
                        ? (0, token_security_js_1.scanTokenOnce)(ctx.quote_token_id, ctx.quote_denom)
                        : Promise.resolve(),
                ]);
                // 5) matrix (pool + tokens) across all standard buckets
                await Promise.allSettled([
                    (0, matrix_rollups_js_1.refreshPoolMatrixOnce)(ctx.pool_id),
                    (0, matrix_rollups_js_1.refreshTokenMatrixOnce)(ctx.base_token_id),
                    (ctx.quote_denom !== 'uzig')
                        ? (0, matrix_rollups_js_1.refreshTokenMatrixOnce)(ctx.quote_token_id)
                        : Promise.resolve(),
                ]);
                // 6) Initial price & OHLCV seed:
                //    prefer first provide_liquidity trade reserves; fall back to LCD pool reserves if needed.
                try {
                    await seedInitialFromFirstProvide(ctx);
                }
                catch (e) {
                    (0, log_js_1.warn)('[fasttrack/init-from-provide]', e.message);
                }
                (0, log_js_1.info)('[fasttrack] done for pool', ctx.pool_id);
                break; // success
            }
            catch (e) {
                const msg = String(e?.message || e || '');
                if (msg.includes('Connection terminated unexpectedly') || msg.includes('ECONNRESET')) {
                    (0, log_js_1.warn)('[fasttrack] db connection dropped, retrying', { attempt: attempts, error: msg });
                    await sleep(1000 * attempts);
                    continue;
                }
                (0, log_js_1.warn)('[fasttrack]', msg);
                break;
            }
        }
    });
}

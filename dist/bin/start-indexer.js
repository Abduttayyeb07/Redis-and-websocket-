"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// bin/start-indexer.js
require("dotenv/config");
const db_js_1 = require("../lib/db.js");
const rpc_js_1 = require("../lib/rpc.js");
const log_js_1 = require("../lib/log.js");
const checkpoint_js_1 = require("../core/checkpoint.js");
const block_processor_js_1 = require("../core/block-processor.js");
const trades_js_1 = require("../core/trades.js");
const ohlcv_js_1 = require("../core/ohlcv.js");
const pool_state_js_1 = require("../core/pool_state.js");
const ENV_MAX_BLOCKS = parseInt(process.env.MAX_BLOCKS || '0', 10); // <=0 => infinite
const POLL_SLEEP_MS = parseInt(process.env.POLL_SLEEP_MS || '400', 10);
const PIPELINE_DEPTH = parseInt(process.env.PIPELINE_DEPTH || '3', 10);
const BLOCK_CAP = Number.isFinite(ENV_MAX_BLOCKS) && ENV_MAX_BLOCKS > 0 ? ENV_MAX_BLOCKS : Infinity;
const IS_INFINITE_MODE = !Number.isFinite(BLOCK_CAP);
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
// Local helper (avoid fragile import)
const unwrapStatus = (j) => {
    const h = j?.result?.sync_info?.latest_block_height
        ?? j?.sync_info?.latest_block_height
        ?? null;
    const n = Number(h);
    return Number.isFinite(n) ? n : null;
};
async function drainAll() {
    await Promise.all([(0, trades_js_1.drainTrades)(), (0, ohlcv_js_1.drainOHLCV)(), (0, pool_state_js_1.drainPoolState)()]);
}
async function main() {
    await (0, db_js_1.init)();
    const tip0 = unwrapStatus(await (0, rpc_js_1.getStatus)());
    if (!tip0)
        throw new Error('status: no latest_block_height');
    const saved = await (0, checkpoint_js_1.readCheckpoint)();
    let current = (saved !== null && saved !== undefined) ? Number(saved) : tip0;
    (0, log_js_1.info)('startup heights:', { tip: tip0, saved, start: current, cap: IS_INFINITE_MODE ? 'infinite' : BLOCK_CAP });
    let processed = 0;
    const inflight = new Map(); // height -> Promise
    const commitInOrder = async () => {
        const keys = Array.from(inflight.keys()).sort((a, b) => a - b);
        for (const h of keys) {
            const p = inflight.get(h);
            if (!p)
                continue;
            const r = await p.catch(e => ({ ok: false, error: e }));
            inflight.delete(h);
            await (0, checkpoint_js_1.writeCheckpoint)(h);
            processed++;
            const progress = IS_INFINITE_MODE ? `(${processed})` : `(${processed}/${BLOCK_CAP})`;
            (0, log_js_1.info)('done height', h, progress);
            await drainAll();
            if (r && r.ok === false && r.error) {
                // keep going, but show error
                (0, log_js_1.err)(`height ${h} error:`, r.error.stack || r.error);
            }
        }
    };
    while (processed < BLOCK_CAP) {
        const tipNow = unwrapStatus(await (0, rpc_js_1.getStatus)()) ?? tip0;
        // fill pipeline
        while (inflight.size < PIPELINE_DEPTH && current <= tipNow && processed + inflight.size < BLOCK_CAP) {
            const h = current++;
            inflight.set(h, (async () => {
                try {
                    await (0, block_processor_js_1.processHeight)(h);
                    return { ok: true };
                }
                catch (e) {
                    return { ok: false, error: e };
                }
            })());
        }
        await commitInOrder();
        if (current > tipNow)
            await sleep(POLL_SLEEP_MS);
    }
    await drainAll();
}
process.on('SIGINT', async () => { await drainAll().catch(() => { }); await (0, db_js_1.close)(); process.exit(0); });
process.on('SIGTERM', async () => { await drainAll().catch(() => { }); await (0, db_js_1.close)(); process.exit(0); });
main()
    .then(async () => { await (0, db_js_1.close)(); })
    .catch(async (e) => { (0, log_js_1.err)(e); await (0, db_js_1.close)(); process.exit(1); });

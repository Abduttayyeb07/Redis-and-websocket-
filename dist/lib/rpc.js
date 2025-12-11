"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unwrapBlockResults = exports.unwrapBlock = exports.unwrapStatus = exports.getBlockResults = exports.getBlock = exports.getStatus = exports.rpc = void 0;
// lib/rpc.js
const undici_1 = require("undici");
const promises_1 = require("node:timers/promises");
const log_js_1 = require("./log.js");
const RPCS = [process.env.RPC_PRIMARY, process.env.RPC_BACKUP].filter(Boolean);
if (!RPCS.length)
    (0, log_js_1.warn)('RPC endpoints are empty; set RPC_PRIMARY in .env');
let rpcIndex = 0;
async function httpJSON(baseList, idxRef, path) {
    if (!baseList.length)
        throw new Error('no RPC endpoints configured');
    for (let attempt = 0;; attempt++) {
        const base = baseList[(idxRef + attempt) % baseList.length];
        try {
            const url = `${base}${path}`;
            (0, log_js_1.debug)('RPC →', url);
            const r = await (0, undici_1.fetch)(url, { headers: { accept: 'application/json' } });
            if (r.status === 429 || r.status >= 500)
                throw new Error(`HTTP ${r.status}`);
            return await r.json();
        }
        catch (e) {
            const backoff = Math.min(1000 * Math.pow(1.5, attempt), 10_000) + Math.floor(Math.random() * 250);
            (0, log_js_1.warn)(`rpc ${e.message} ${base}${path} → retry in ${backoff}ms`);
            await (0, promises_1.setTimeout)(backoff);
        }
    }
}
const rpc = (path) => httpJSON(RPCS, rpcIndex++, path);
exports.rpc = rpc;
const getStatus = () => (0, exports.rpc)('/status');
exports.getStatus = getStatus;
const getBlock = (h) => (0, exports.rpc)(`/block?height=${h}`);
exports.getBlock = getBlock;
const getBlockResults = (h) => (0, exports.rpc)(`/block_results?height=${h}`);
exports.getBlockResults = getBlockResults;
const unwrapStatus = j => j?.result?.sync_info?.latest_block_height ? Number(j.result.sync_info.latest_block_height) : null;
exports.unwrapStatus = unwrapStatus;
const unwrapBlock = j => (j?.result?.block ? { header: j.result.block.header, txs: j.result.block.data?.txs || [] } : null);
exports.unwrapBlock = unwrapBlock;
const unwrapBlockResults = j => ({ txs_results: j?.result?.txs_results || [] });
exports.unwrapBlockResults = unwrapBlockResults;
exports.default = {
    rpc: exports.rpc, getStatus: exports.getStatus, getBlock: exports.getBlock, getBlockResults: exports.getBlockResults,
    unwrapStatus: exports.unwrapStatus, unwrapBlock: exports.unwrapBlock, unwrapBlockResults: exports.unwrapBlockResults
};

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startRedisOhlcv = startRedisOhlcv;
// jobs/redis-ohlcv.js
// Redis stream consumer that aggregates 1m OHLCV in Redis and publishes updates.
const redis_js_1 = require("../lib/redis.js");
const redis_pubsub_js_1 = require("../lib/redis-pubsub.js");
const log_js_1 = require("../lib/log.js");
const ohlcv_js_1 = require("../core/ohlcv.js");
const STREAM = process.env.REDIS_TRADE_STREAM || 'trades:new';
const GROUP = process.env.REDIS_TRADE_GROUP || 'ohlcv-group';
const CONSUMER = process.env.REDIS_TRADE_CONSUMER || `worker-${process.pid}`;
const STATE_TTL_SEC = Number(process.env.REDIS_OHLCV_TTL_SEC || 7200);
const PERSIST_TO_DB = process.env.REDIS_OHLCV_PERSIST === '1';
const redis = (0, redis_js_1.getRedis)();
function bucketStart(ts) {
    const ms = typeof ts === 'number' ? ts : Date.parse(ts);
    return new Date(Math.floor(ms / 60000) * 60000).toISOString();
}
async function ensureGroup() {
    try {
        await redis.xgroup('CREATE', STREAM, GROUP, '$', 'MKSTREAM');
        (0, log_js_1.info)('[redis-ohlcv] group created', { STREAM, GROUP });
    }
    catch (e) {
        if (!String(e.message).includes('BUSYGROUP')) {
            (0, log_js_1.warn)('[redis-ohlcv] group create failed', e.message);
        }
    }
}
async function loadState(poolId) {
    const key = `ohlcv:1m:${poolId}`;
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
}
async function saveState(state) {
    const key = `ohlcv:1m:${state.pool_id}`;
    await redis.set(key, JSON.stringify(state), 'EX', STATE_TTL_SEC);
}
async function sealAndPublish(state) {
    if (!state)
        return;
    await (0, redis_pubsub_js_1.publishOhlcvUpdate)(state);
    if (PERSIST_TO_DB) {
        try {
            await (0, ohlcv_js_1.upsertOHLCV1m)({
                pool_id: state.pool_id,
                bucket_start: new Date(state.bucket_start),
                price: state.close,
                vol_zig: state.volume_zig,
                trade_inc: state.trade_count,
                liquidity_zig: state.liquidity_zig ?? null,
            });
        }
        catch (e) {
            (0, log_js_1.warn)('[redis-ohlcv] persist failed', e.message);
        }
    }
}
function updateCandle(state, trade) {
    const price = Number(trade.price);
    const vol = Number(trade.vol_zig || 0);
    const tradeInc = Number(trade.trade_inc || 0);
    const liquidity = trade.liquidity_zig != null ? Number(trade.liquidity_zig) : null;
    if (trade.token_id)
        state.token_id = trade.token_id;
    if (!state.open)
        state.open = price;
    state.high = state.high != null ? Math.max(state.high, price) : price;
    state.low = state.low != null ? Math.min(state.low, price) : price;
    state.close = price;
    state.volume_zig = Number(state.volume_zig || 0) + vol;
    state.trade_count = Number(state.trade_count || 0) + tradeInc;
    if (liquidity != null)
        state.liquidity_zig = liquidity;
    state.updated_at = new Date().toISOString();
    return state;
}
async function handleTrade(trade) {
    const poolId = trade.pool_id;
    if (!poolId)
        return;
    const bucket = bucketStart(trade.ts || trade.timestamp || trade.created_at || Date.now());
    const current = await loadState(poolId);
    if (current && current.bucket_start !== bucket) {
        await sealAndPublish(current);
        const next = {
            pool_id: poolId,
            token_id: trade.token_id || null,
            bucket_start: bucket,
            open: current.close,
            high: null,
            low: null,
            close: null,
            volume_zig: 0,
            trade_count: 0,
            liquidity_zig: current.liquidity_zig ?? null,
        };
        const updated = updateCandle(next, trade);
        await saveState(updated);
        return;
    }
    const base = current ?? {
        pool_id: poolId,
        token_id: trade.token_id || null,
        bucket_start: bucket,
        open: null,
        high: null,
        low: null,
        close: null,
        volume_zig: 0,
        trade_count: 0,
        liquidity_zig: null,
    };
    const updated = updateCandle(base, trade);
    await saveState(updated);
}
function parseEntry(fields) {
    const obj = {};
    for (let i = 0; i < fields.length; i += 2) {
        obj[fields[i]] = fields[i + 1];
    }
    return obj;
}
async function startRedisOhlcv() {
    await ensureGroup();
    (0, log_js_1.info)('[redis-ohlcv] consumer starting', { STREAM, GROUP, CONSUMER, PERSIST_TO_DB });
    while (true) {
        try {
            const res = await redis.xreadgroup('GROUP', GROUP, CONSUMER, 'BLOCK', 5000, 'COUNT', 100, 'STREAMS', STREAM, '>');
            if (!res)
                continue;
            for (const [, entries] of res) {
                for (const [id, fields] of entries) {
                    const trade = parseEntry(fields);
                    await handleTrade(trade);
                    await redis.xack(STREAM, GROUP, id);
                }
            }
        }
        catch (e) {
            (0, log_js_1.warn)('[redis-ohlcv] loop error', e.message);
            await new Promise(r => setTimeout(r, 500));
        }
    }
}

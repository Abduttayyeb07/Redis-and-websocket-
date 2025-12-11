"use strict";
// jobs/token-redis-stats.js
// Periodically compute per-token stats from DB and cache in Redis.
// Fields per token:
//  - circ_supply (display units)
//  - price_zig / price_usd
//  - mcap_zig / mcap_usd
//  - exponent
//  - ts (ISO)
Object.defineProperty(exports, "__esModule", { value: true });
exports.startTokenRedisStats = startTokenRedisStats;
const db_js_1 = require("../lib/db.js");
const redis_js_1 = require("../lib/redis.js");
const log_js_1 = require("../lib/log.js");
const INTERVAL_SEC = Number(process.env.TOKEN_REDIS_STATS_SEC || 60);
async function fetchZigUsd() {
    const { rows } = await db_js_1.DB.query(`
    SELECT zig_usd FROM exchange_rates
    ORDER BY ts DESC
    LIMIT 1
  `);
    return rows[0]?.zig_usd != null ? Number(rows[0].zig_usd) : null;
}
async function fetchTokenPrices() {
    // Latest price per token (any pool), joining tokens for supply/exp
    const { rows } = await db_js_1.DB.query(`
    SELECT
      t.token_id,
      t.denom,
      COALESCE(t.exponent, 6) AS exp,
      t.total_supply_base,
      p.price_in_zig
    FROM tokens t
    JOIN LATERAL (
      SELECT price_in_zig
      FROM prices pr
      WHERE pr.token_id = t.token_id
      ORDER BY pr.updated_at DESC
      LIMIT 1
    ) p ON TRUE
    WHERE p.price_in_zig IS NOT NULL
  `);
    return rows;
}
function toNumber(x) {
    const n = Number(x);
    return Number.isFinite(n) ? n : null;
}
function calcStats(row, zigUsd) {
    const exp = toNumber(row.exp) ?? 0;
    const supplyBase = toNumber(row.total_supply_base);
    const priceZig = toNumber(row.price_in_zig);
    const circ = supplyBase != null
        ? supplyBase / Math.pow(10, exp)
        : null;
    const mcapZig = circ != null && priceZig != null
        ? circ * priceZig
        : null;
    const priceUsd = priceZig != null && zigUsd != null
        ? priceZig * zigUsd
        : null;
    const mcapUsd = mcapZig != null && zigUsd != null
        ? mcapZig * zigUsd
        : null;
    return { circ, priceZig, priceUsd, mcapZig, mcapUsd, exp };
}
async function pushToRedis(rows) {
    const redis = (0, redis_js_1.getRedis)();
    const ts = new Date().toISOString();
    for (const r of rows) {
        const keyId = `token:${r.token_id}:stats`;
        const keyDenom = r.denom ? `token:${r.denom}:stats` : null;
        const fields = Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, v == null ? '' : String(v)]));
        fields.ts = ts;
        fields.exponent = String(r.data.exp ?? '');
        try {
            await redis.hset(keyId, fields);
            if (keyDenom)
                await redis.hset(keyDenom, fields);
        }
        catch (e) {
            (0, log_js_1.warn)('[token-redis-stats] redis hset failed', e.message);
        }
    }
}
async function computeAndStore() {
    try {
        const zigUsd = await fetchZigUsd();
        const rows = await fetchTokenPrices();
        const enriched = rows.map((r) => ({
            token_id: r.token_id,
            denom: r.denom,
            data: calcStats(r, zigUsd),
        }));
        await pushToRedis(enriched);
        (0, log_js_1.info)('[token-redis-stats] updated', enriched.length, 'tokens');
    }
    catch (e) {
        (0, log_js_1.warn)('[token-redis-stats]', e.message);
    }
}
function startTokenRedisStats() {
    (async function loop() {
        while (true) {
            await computeAndStore();
            await new Promise((res) => setTimeout(res, INTERVAL_SEC * 1000));
        }
    })().catch(() => { });
}

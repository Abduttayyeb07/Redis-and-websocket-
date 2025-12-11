"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// bin/start-jobs.js (CJS-friendly)
require("dotenv/config");
const db_js_1 = require("../lib/db.js");
const log_js_1 = require("../lib/log.js");
const meta_refresher_js_1 = require("../jobs/meta-refresher.js");
const holders_refresher_js_1 = require("../jobs/holders-refresher.js");
const price_from_reserves_js_1 = require("../jobs/price-from-reserves.js");
const leaderboards_js_1 = require("../jobs/leaderboards.js");
const partitions_js_1 = require("../jobs/partitions.js");
const token_security_js_1 = require("../jobs/token-security.js");
const fx_zig_js_1 = require("../jobs/fx-zig.js");
const matrix_rollups_js_1 = __importDefault(require("../jobs/matrix-rollups.js"));
const ibc_meta_refresher_js_1 = require("../jobs/ibc-meta-refresher.js");
const fasttrack_listener_js_1 = require("../jobs/fasttrack-listener.js");
const redis_ohlcv_js_1 = require("../jobs/redis-ohlcv.js");
const token_redis_stats_js_1 = require("../jobs/token-redis-stats.js");
async function main() {
    await (0, db_js_1.init)();
    (0, log_js_1.info)('jobs: starting');
    // periodic jobs
    matrix_rollups_js_1.default.start();
    (0, meta_refresher_js_1.startMetaRefresher)();
    (0, holders_refresher_js_1.startHoldersRefresher)();
    (0, price_from_reserves_js_1.startPriceFromReserves)();
    (0, leaderboards_js_1.startLeaderboards)();
    (0, partitions_js_1.startPartitionsMaintainer)();
    (0, token_security_js_1.startTokenSecurityScanner)();
    (0, fx_zig_js_1.startFx)();
    (0, ibc_meta_refresher_js_1.startIbcMetaRefresher)();
    (0, token_redis_stats_js_1.startTokenRedisStats)();
    // fast-track listener
    (0, fasttrack_listener_js_1.startFasttrackListener)();
    if (process.env.ENABLE_REDIS_OHLCV === '1') {
        (0, redis_ohlcv_js_1.startRedisOhlcv)().catch(e => console.error('[redis-ohlcv] fatal', e));
    }
    // keep process alive
    setInterval(() => { }, 1 << 30);
}
main().catch(e => {
    console.error(e);
    process.exit(1);
});

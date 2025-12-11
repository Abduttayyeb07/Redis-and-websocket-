"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Entities = void 0;
const tokens_js_1 = require("./tokens.js");
const pools_js_1 = require("./pools.js");
const trades_js_1 = require("./trades.js");
const pool_state_js_1 = require("./pool_state.js");
const prices_js_1 = require("./prices.js");
const ohlcv_1m_js_1 = require("./ohlcv_1m.js");
const pool_matrix_js_1 = require("./pool_matrix.js");
const token_matrix_js_1 = require("./token_matrix.js");
const index_state_js_1 = require("./index_state.js");
const holders_js_1 = require("./holders.js");
const token_holders_stats_js_1 = require("./token_holders_stats.js");
const price_ticks_js_1 = require("./price_ticks.js");
const leaderboard_traders_js_1 = require("./leaderboard_traders.js");
const large_trades_js_1 = require("./large_trades.js");
const exchange_rates_js_1 = require("./exchange_rates.js");
const wallets_js_1 = require("./wallets.js");
const watchlist_js_1 = require("./watchlist.js");
const alerts_js_1 = require("./alerts.js");
const alert_events_js_1 = require("./alert_events.js");
const token_twitter_js_1 = require("./token_twitter.js");
exports.Entities = [
    tokens_js_1.TokensEntity,
    pools_js_1.PoolsEntity,
    trades_js_1.TradesEntity,
    pool_state_js_1.PoolStateEntity,
    prices_js_1.PricesEntity,
    ohlcv_1m_js_1.Ohlcv1mEntity,
    pool_matrix_js_1.PoolMatrixEntity,
    token_matrix_js_1.TokenMatrixEntity,
    index_state_js_1.IndexStateEntity,
    holders_js_1.HoldersEntity,
    token_holders_stats_js_1.TokenHoldersStatsEntity,
    price_ticks_js_1.PriceTicksEntity,
    leaderboard_traders_js_1.LeaderboardTradersEntity,
    large_trades_js_1.LargeTradesEntity,
    exchange_rates_js_1.ExchangeRatesEntity,
    wallets_js_1.WalletsEntity,
    watchlist_js_1.WatchlistEntity,
    alerts_js_1.AlertsEntity,
    alert_events_js_1.AlertEventsEntity,
    token_twitter_js_1.TokenTwitterEntity,
];

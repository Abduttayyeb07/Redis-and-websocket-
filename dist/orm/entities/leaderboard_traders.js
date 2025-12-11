"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaderboardTradersEntity = void 0;
const typeorm_1 = require("typeorm");
exports.LeaderboardTradersEntity = new typeorm_1.EntitySchema({
    name: 'leaderboard_traders',
    tableName: 'leaderboard_traders',
    columns: {
        bucket: { type: 'text', primary: true },
        address: { type: 'text', primary: true },
        trades_count: { type: 'int' },
        volume_zig: { type: 'numeric', precision: 38, scale: 8 },
        gross_pnl_zig: { type: 'numeric', precision: 38, scale: 8 },
        updated_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

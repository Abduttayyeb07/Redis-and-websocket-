"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenHoldersStatsEntity = void 0;
const typeorm_1 = require("typeorm");
exports.TokenHoldersStatsEntity = new typeorm_1.EntitySchema({
    name: 'token_holders_stats',
    tableName: 'token_holders_stats',
    columns: {
        token_id: { type: 'bigint', primary: true },
        holders_count: { type: 'bigint' },
        updated_at: { type: 'timestamptz' },
    },
});

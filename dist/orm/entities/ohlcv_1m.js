"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Ohlcv1mEntity = void 0;
const typeorm_1 = require("typeorm");
exports.Ohlcv1mEntity = new typeorm_1.EntitySchema({
    name: 'ohlcv_1m',
    tableName: 'ohlcv_1m',
    columns: {
        pool_id: { type: 'bigint', primary: true },
        bucket_start: { type: 'timestamptz', primary: true },
        open: { type: 'numeric', precision: 38, scale: 18 },
        high: { type: 'numeric', precision: 38, scale: 18 },
        low: { type: 'numeric', precision: 38, scale: 18 },
        close: { type: 'numeric', precision: 38, scale: 18 },
        volume_zig: { type: 'numeric', precision: 38, scale: 8, default: 0 },
        trade_count: { type: 'int', default: 0 },
        liquidity_zig: { type: 'numeric', precision: 38, scale: 8, nullable: true },
    },
});

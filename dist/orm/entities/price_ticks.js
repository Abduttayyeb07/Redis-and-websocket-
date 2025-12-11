"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PriceTicksEntity = void 0;
const typeorm_1 = require("typeorm");
exports.PriceTicksEntity = new typeorm_1.EntitySchema({
    name: 'price_ticks',
    tableName: 'price_ticks',
    columns: {
        pool_id: { type: 'bigint', primary: true },
        token_id: { type: 'bigint' },
        price_in_zig: { type: 'numeric', precision: 38, scale: 18 },
        ts: { type: 'timestamptz', primary: true, default: () => 'now()' },
    },
});

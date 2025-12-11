"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PricesEntity = void 0;
const typeorm_1 = require("typeorm");
exports.PricesEntity = new typeorm_1.EntitySchema({
    name: 'prices',
    tableName: 'prices',
    columns: {
        price_id: { type: 'bigint', primary: true, generated: true },
        token_id: { type: 'bigint' },
        pool_id: { type: 'bigint' },
        price_in_zig: { type: 'numeric', precision: 38, scale: 18 },
        is_pair_native: { type: 'boolean' },
        updated_at: { type: 'timestamptz' },
    },
});

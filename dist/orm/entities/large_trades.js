"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LargeTradesEntity = void 0;
const typeorm_1 = require("typeorm");
exports.LargeTradesEntity = new typeorm_1.EntitySchema({
    name: 'large_trades',
    tableName: 'large_trades',
    columns: {
        id: { type: 'bigint', primary: true, generated: true },
        bucket: { type: 'text' },
        pool_id: { type: 'bigint' },
        tx_hash: { type: 'text' },
        signer: { type: 'text', nullable: true },
        value_zig: { type: 'numeric', precision: 38, scale: 8 },
        direction: { type: 'text' },
        created_at: { type: 'timestamptz' },
        inserted_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

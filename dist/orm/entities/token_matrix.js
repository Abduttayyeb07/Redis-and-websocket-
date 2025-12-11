"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenMatrixEntity = void 0;
const typeorm_1 = require("typeorm");
exports.TokenMatrixEntity = new typeorm_1.EntitySchema({
    name: 'token_matrix',
    tableName: 'token_matrix',
    columns: {
        token_id: { type: 'bigint', primary: true },
        bucket: { type: 'text', primary: true },
        price_in_zig: { type: 'numeric', precision: 38, scale: 18, nullable: true },
        mcap_zig: { type: 'numeric', precision: 38, scale: 8, nullable: true },
        fdv_zig: { type: 'numeric', precision: 38, scale: 8, nullable: true },
        holders: { type: 'bigint', nullable: true },
        updated_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

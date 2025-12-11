"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HoldersEntity = void 0;
const typeorm_1 = require("typeorm");
exports.HoldersEntity = new typeorm_1.EntitySchema({
    name: 'holders',
    tableName: 'holders',
    columns: {
        token_id: { type: 'bigint', primary: true },
        address: { type: 'text', primary: true },
        balance_base: { type: 'numeric', precision: 78, scale: 0 },
        updated_at: { type: 'timestamptz' },
        last_seen_height: { type: 'bigint', nullable: true },
    },
});

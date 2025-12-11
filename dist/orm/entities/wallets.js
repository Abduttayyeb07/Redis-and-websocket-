"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WalletsEntity = void 0;
const typeorm_1 = require("typeorm");
exports.WalletsEntity = new typeorm_1.EntitySchema({
    name: 'wallets',
    tableName: 'wallets',
    columns: {
        wallet_id: { type: 'bigint', primary: true, generated: true },
        address: { type: 'text', unique: true },
        display_name: { type: 'text', nullable: true },
        created_at: { type: 'timestamptz', default: () => 'now()' },
        last_seen: { type: 'timestamptz', nullable: true },
        last_seen_at: { type: 'timestamptz', nullable: true },
    },
});

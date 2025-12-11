"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PoolsEntity = void 0;
const typeorm_1 = require("typeorm");
exports.PoolsEntity = new typeorm_1.EntitySchema({
    name: 'pools',
    tableName: 'pools',
    columns: {
        pool_id: { type: 'bigint', primary: true, generated: true },
        pair_contract: { type: 'text', unique: true },
        base_token_id: { type: 'bigint' },
        quote_token_id: { type: 'bigint' },
        lp_token_denom: { type: 'text', nullable: true },
        pair_type: { type: 'text' },
        is_uzig_quote: { type: 'boolean', default: false },
        factory_contract: { type: 'text', nullable: true },
        router_contract: { type: 'text', nullable: true },
        created_at: { type: 'timestamptz', nullable: true },
        created_height: { type: 'bigint', nullable: true },
        created_tx_hash: { type: 'text', nullable: true },
        signer: { type: 'text', nullable: true },
    },
});

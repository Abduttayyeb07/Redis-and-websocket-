"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IndexStateEntity = void 0;
const typeorm_1 = require("typeorm");
exports.IndexStateEntity = new typeorm_1.EntitySchema({
    name: 'index_state',
    tableName: 'index_state',
    columns: {
        id: { type: 'text', primary: true },
        last_height: { type: 'bigint' },
        updated_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

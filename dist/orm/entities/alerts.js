"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlertsEntity = void 0;
const typeorm_1 = require("typeorm");
exports.AlertsEntity = new typeorm_1.EntitySchema({
    name: 'alerts',
    tableName: 'alerts',
    columns: {
        alert_id: { type: 'bigint', primary: true, generated: true },
        wallet_id: { type: 'bigint' },
        alert_type: { type: 'text' },
        params: { type: 'jsonb' },
        is_active: { type: 'boolean', default: true },
        throttle_sec: { type: 'int', default: 300 },
        last_triggered: { type: 'timestamptz', nullable: true },
        created_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

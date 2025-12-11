"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlertEventsEntity = void 0;
const typeorm_1 = require("typeorm");
exports.AlertEventsEntity = new typeorm_1.EntitySchema({
    name: 'alert_events',
    tableName: 'alert_events',
    columns: {
        id: { type: 'bigint', primary: true, generated: true },
        alert_id: { type: 'bigint' },
        wallet_id: { type: 'bigint' },
        kind: { type: 'text' },
        payload: { type: 'jsonb' },
        triggered_at: { type: 'timestamptz', default: () => 'now()' },
    },
});

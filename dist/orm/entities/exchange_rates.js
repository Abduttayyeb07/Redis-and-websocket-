"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExchangeRatesEntity = void 0;
const typeorm_1 = require("typeorm");
exports.ExchangeRatesEntity = new typeorm_1.EntitySchema({
    name: 'exchange_rates',
    tableName: 'exchange_rates',
    columns: {
        ts: { type: 'timestamptz', primary: true },
        zig_usd: { type: 'numeric', precision: 38, scale: 8 },
    },
});

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DB = void 0;
exports.init = init;
exports.tx = tx;
exports.queryRetry = queryRetry;
exports.close = close;
// lib/db.js
require("dotenv/config");
const typeorm_1 = require("typeorm");
const index_js_1 = require("../orm/entities/index.js");
const log_js_1 = require("./log.js");
const DEFAULTS = {
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    statement_timeout: '120s',
    idle_in_transaction_session_timeout: '60s'
};
const dataSource = new typeorm_1.DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    synchronize: false,
    logging: false,
    entities: index_js_1.Entities,
    extra: {
        max: DEFAULTS.max,
        idleTimeoutMillis: DEFAULTS.idleTimeoutMillis,
        connectionTimeoutMillis: DEFAULTS.connectionTimeoutMillis,
        statement_timeout: DEFAULTS.statement_timeout,
        idle_in_transaction_session_timeout: DEFAULTS.idle_in_transaction_session_timeout,
        keepAlive: true,
        keepAliveInitialDelayMillis: 30000
    }
});
// keep native query for TypeORM use, and provide pg-like shape ({ rows }) for existing callers
const rawQuery = dataSource.query.bind(dataSource);
dataSource.queryRaw = rawQuery;
dataSource.query = async (sql, params) => {
    const rows = await rawQuery(sql, params);
    return { rows };
};
exports.DB = dataSource;
async function init() {
    try {
        if (!exports.DB.isInitialized) {
            await exports.DB.initialize();
        }
        const r = await exports.DB.query('SELECT NOW() as now');
        (0, log_js_1.info)('db connected @', r.rows?.[0]?.now);
    }
    catch (e) {
        (0, log_js_1.err)('db connect failed:', e.message);
        throw e;
    }
}
async function tx(fn) {
    const runner = exports.DB.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
        const res = await fn(runner.manager);
        await runner.commitTransaction();
        return res;
    }
    catch (e) {
        await runner.rollbackTransaction();
        throw e;
    }
    finally {
        await runner.release();
    }
}
/** simple helper that retries transient failures a few times */
async function queryRetry(sql, args = [], attempts = 3) {
    for (let i = 0; i < attempts; i++) {
        try {
            return await exports.DB.query(sql, args);
        }
        catch (e) {
            const last = i === attempts - 1;
            if (last)
                throw e;
            (0, log_js_1.warn)('db retry', i + 1, e.message);
            await new Promise(r => setTimeout(r, 150 * (i + 1)));
        }
    }
}
/** graceful shutdown */
async function close() {
    try {
        if (exports.DB.isInitialized) {
            await exports.DB.destroy();
            (0, log_js_1.info)('db connection closed');
        }
    }
    catch (e) {
        (0, log_js_1.warn)('db close error:', e.message);
    }
}
exports.default = { DB: exports.DB, init, tx, queryRetry, close };

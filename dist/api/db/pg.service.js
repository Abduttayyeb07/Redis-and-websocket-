"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PgService = void 0;
const common_1 = require("@nestjs/common");
const pg_1 = require("pg");
let PgService = class PgService {
    constructor() {
        this.pool = new pg_1.Pool({
            host: process.env.PG_HOST,
            port: Number(process.env.PG_PORT || 6432),
            database: process.env.PG_DATABASE,
            user: process.env.PG_USER,
            password: process.env.PG_PASSWORD,
            // pool sizing for API services (keep modest; let PgBouncer fan-in)
            max: Number(process.env.DB_POOL_MAX || 12),
            // how long idle clients stay open in the pool
            idleTimeoutMillis: Number(process.env.DB_IDLE_MS || 30_000),
            // how long to wait to get a client from the pool before throwing
            connectionTimeoutMillis: Number(process.env.DB_CONN_TIMEOUT_MS || 10_000),
            // allows process to exit when only the pool is left idle
            // allowExitOnIdle: true,
        });
    }
    /**
     * Run a single query with an optional per-statement timeout.
     * T is the row type (defaults to generic QueryResultRow).
     */
    async query(text, params) {
        const statementTimeout = Number(process.env.DB_STATEMENT_TIMEOUT_MS || 0);
        // 1) borrow a client from the pool
        const client = await this.pool.connect();
        try {
            // 2) set a LOCAL statement timeout (only for this transaction/statement scope)
            if (statementTimeout > 0) {
                await client.query(`SET LOCAL statement_timeout = '${statementTimeout}ms'`);
            }
            // 3) run the actual query
            return await client.query(text, params);
        }
        finally {
            // 4) always release client back to pool (even if an error occurs)
            client.release();
        }
    }
    /**
     * Use an explicit client when you need multiple queries atomically
     * (e.g., begin/commit). You provide a function that receives the client.
     */
    async withClient(fn) {
        const client = await this.pool.connect();
        try {
            const statementTimeout = Number(process.env.DB_STATEMENT_TIMEOUT_MS || 0);
            if (statementTimeout > 0) {
                await client.query(`SET LOCAL statement_timeout = '${statementTimeout}ms'`);
            }
            return await fn(client);
        }
        finally {
            client.release();
        }
    }
    /**
     * Nest calls this when the app shuts down; we close the pool cleanly.
     */
    async onModuleDestroy() {
        await this.pool.end();
    }
};
exports.PgService = PgService;
exports.PgService = PgService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], PgService);

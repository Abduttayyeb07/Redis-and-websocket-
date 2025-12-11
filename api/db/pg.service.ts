import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class PgService implements OnModuleDestroy {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: process.env.PG_HOST || '159.223.28.88',
      port: Number(process.env.PG_PORT || 5434),
      database: process.env.PG_DATABASE || 'zigdex',
      user: process.env.PG_USER || 'zigdex',
      password: process.env.PG_PASSWORD || 'zigdex',

      // pool sizing for API services (keep modest; let PgBouncer fan-in)
      max: Number(process.env.DB_POOL_MAX || 12),

      // how long idle clients stay open in the pool
      idleTimeoutMillis: Number(process.env.DB_IDLE_MS || 30_000),

      // how long to wait to get a client from the pool before throwing
      connectionTimeoutMillis: Number(process.env.DB_CONN_TIMEOUT_MS || 10_000),

      // allows process to exit when only the pool is left idle
      // allowExitOnIdle: true,
    } as any);
  }

  /**
   * Run a single query with an optional per-statement timeout.
   * T is the row type (defaults to generic QueryResultRow).
   */
  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: any[],
  ): Promise<QueryResult<T>> {
    const statementTimeout = Number(process.env.DB_STATEMENT_TIMEOUT_MS || 0);

    // 1) borrow a client from the pool
    const client = await this.pool.connect();
    try {
      // 2) set a LOCAL statement timeout (only for this transaction/statement scope)
      if (statementTimeout > 0) {
        await client.query(`SET LOCAL statement_timeout = '${statementTimeout}ms'`);
      }
      // 3) run the actual query
      return await client.query<T>(text, params);
    } finally {
      // 4) always release client back to pool (even if an error occurs)
      client.release();
    }
  }

  /**
   * Use an explicit client when you need multiple queries atomically
   * (e.g., begin/commit). You provide a function that receives the client.
   */
  async withClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      const statementTimeout = Number(process.env.DB_STATEMENT_TIMEOUT_MS || 0);
      if (statementTimeout > 0) {
        await client.query(`SET LOCAL statement_timeout = '${statementTimeout}ms'`);
      }
      return await fn(client);
    } finally {
      client.release();
    }
  }

  /**
   * Nest calls this when the app shuts down; we close the pool cleanly.
   */
  async onModuleDestroy() {
    await this.pool.end();
  }
}

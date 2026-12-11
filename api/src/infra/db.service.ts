// db.service.ts — connection to Postgres.
// A "pool" keeps a few connections open and reuses them,
// so each request doesn't pay the cost of opening a new connection.
import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool, QueryResultRow } from "pg";

@Injectable() // = "Nest, you create this once and give it to whoever asks for it"
export class DbService implements OnModuleDestroy {
  private pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? "postgres://qrun:qrun@localhost:55432/qrun",
    max: 10, // at most 10 open connections
  });

  // $1, $2 placeholders: values are sent separately from the SQL,
  // so user input can never change the query (protects against SQL injection).
  async query<T extends QueryResultRow = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.pool.query<T>(sql, params);
    return result.rows;
  }

  async onModuleDestroy() {
    await this.pool.end(); // close connections cleanly when the app stops
  }
}

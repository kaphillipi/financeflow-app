import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema.js';

export type Db = ReturnType<typeof drizzlePglite<typeof schema>> | ReturnType<typeof drizzlePg<typeof schema>>;
/** Tipo usado pelos serviços: tanto o banco quanto uma transação aberta nele. */
export type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../drizzle');

export interface DbHandle {
  db: Db;
  close: () => Promise<void>;
}

/**
 * Abre o banco a partir da URL:
 * - postgres://...           → PostgreSQL real (produção)
 * - pglite:memory            → Postgres em memória (testes)
 * - pglite:./caminho/pasta   → Postgres embutido em disco (desenvolvimento local, sem instalar nada)
 */
export async function openDb(databaseUrl: string, { runMigrations = true } = {}): Promise<DbHandle> {
  if (databaseUrl.startsWith('pglite:')) {
    const target = databaseUrl.slice('pglite:'.length);
    let client: PGlite;
    if (target === 'memory' || target === '') {
      client = new PGlite();
    } else {
      mkdirSync(target, { recursive: true });
      client = new PGlite(target);
    }
    const db = drizzlePglite(client, { schema });
    if (runMigrations) await migratePglite(db, { migrationsFolder });
    return { db, close: () => client.close() };
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: process.env.DATABASE_SSL === 'false' ? false : undefined,
  });
  const db = drizzlePg(pool, { schema });
  if (runMigrations) await migratePg(db, { migrationsFolder });
  return { db, close: () => pool.end() };
}

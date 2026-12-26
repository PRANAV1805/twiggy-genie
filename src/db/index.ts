import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import * as schema from "./schema";
import { SCHEMA_DDL } from "./ddl";
import { seedCatalogIfEmpty } from "./seed-core";

export type AppDatabase = ReturnType<typeof drizzlePostgres<typeof schema>>;

type DbState = {
  db: AppDatabase;
  mode: "postgres" | "pglite";
  ready: Promise<void>;
  executeRaw: (sql: string) => Promise<void>;
};

const globalForDb = globalThis as unknown as {
  __twiggyDbState?: DbState;
};

function createDbState(): DbState {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl && !databaseUrl.startsWith("pglite:")) {
    const isLocal =
      databaseUrl.includes("localhost") ||
      databaseUrl.includes("127.0.0.1") ||
      databaseUrl.includes("@postgres:");
    const requiresSsl =
      databaseUrl.includes("sslmode=require") || !isLocal;

    const client = postgres(databaseUrl, {
      max: process.env.NODE_ENV === "production" ? 10 : 5,
      idle_timeout: 20,
      connect_timeout: 15,
      ...(requiresSsl ? { ssl: "require" } : {}),
    });
    const db = drizzlePostgres(client, { schema });
    const executeRaw = async (sql: string) => {
      await client.unsafe(sql);
    };
    const state: DbState = {
      db,
      mode: "postgres",
      executeRaw,
      ready: Promise.resolve(),
    };
    state.ready = (async () => {
      await executeRaw(SCHEMA_DDL);
      await seedCatalogIfEmpty(db);
    })();
    return state;
  }

  // Embedded real Postgres (PGlite) for frictionless local dev & testing.
  // Set PGLITE_DATA_DIR=memory:// for isolated ephemeral tests.
  const configuredDir =
    databaseUrl && databaseUrl.startsWith("pglite:")
      ? databaseUrl.slice("pglite:".length)
      : process.env.PGLITE_DATA_DIR?.trim();

  const dataDir =
    configuredDir === "memory://"
      ? undefined
      : configuredDir || path.join(process.cwd(), ".data", "pg");

  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(pglite, { schema }) as unknown as AppDatabase;
  const executeRaw = async (sql: string) => {
    await pglite.exec(sql);
  };

  const state: DbState = {
    db,
    mode: "pglite",
    executeRaw,
    ready: Promise.resolve(),
  };

  state.ready = (async () => {
    await pglite.waitReady;
    await executeRaw(SCHEMA_DDL);
    await seedCatalogIfEmpty(db);
  })();

  return state;
}

function getState(): DbState {
  if (!globalForDb.__twiggyDbState) {
    globalForDb.__twiggyDbState = createDbState();
  }
  return globalForDb.__twiggyDbState;
}

export async function getDb(): Promise<AppDatabase> {
  const state = getState();
  await state.ready;
  return state.db;
}

export function getDbMode(): "postgres" | "pglite" {
  return getState().mode;
}

export function resetDbStateForTests(): void {
  globalForDb.__twiggyDbState = undefined;
}

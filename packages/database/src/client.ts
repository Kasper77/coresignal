import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema.js';

export function createDatabase(connectionString: string) {
  if (!connectionString.trim()) {
    throw new Error('A PostgreSQL connection string is required.');
  }

  const client = postgres(connectionString, { prepare: false });
  const db = drizzle(client, { schema });

  return { client, db };
}

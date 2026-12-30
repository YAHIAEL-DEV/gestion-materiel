import fs from 'node:fs/promises';
import pg from 'pg';

// Une DATE reste un texte AAAA-MM-JJ : pas de décalage de fuseau horaire.
pg.types.setTypeParser(1082, (value) => value);

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  const folder = new URL('../db/migrations/', import.meta.url);
  await pool.query('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
  for (const name of (await fs.readdir(folder)).sort()) {
    const done = await pool.query('SELECT 1 FROM migrations WHERE name = $1', [name]);
    if (done.rowCount) continue;
    const sql = await fs.readFile(new URL(name, folder), 'utf8');
    await transaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
    });
  }
}

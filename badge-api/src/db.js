import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Eén verbinding voor de hele app, één keer geopend bij het starten.
// (Een nieuwe verbinding per query is traag en zet de instellingen hieronder niet.)
export const db = new DatabaseSync(process.env.DB_FILE || 'badges.db');

db.exec('PRAGMA foreign_keys = ON');   // SQLite controleert foreign keys pas als je dit aanzet
db.exec('PRAGMA journal_mode = WAL');  // lezen en schrijven blokkeren elkaar niet
db.exec('PRAGMA busy_timeout = 5000'); // even wachten als de database bezig is, in plaats van meteen een fout

// Maakt de tabellen aan als ze nog niet bestaan.
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

// Voert meerdere schrijfacties uit als één geheel: alles lukt, of niets.
export function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// De datum van vandaag in België, als JJJJ-MM-DD.
// Zo verloopt een badge om middernacht Belgische tijd, niet om middernacht UTC.
export function todayInBelgium() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
}

// De status van een badge, berekend in SQL. Gebruik met de parameter :today.
export const STATUS_SQL = `
  CASE
    WHEN bo.blocked = 1 THEN 'blocked'
    WHEN bo.valid_from > :today THEN 'not_yet_valid'
    WHEN bo.valid_until IS NOT NULL AND bo.valid_until < :today THEN 'expired'
    ELSE 'active'
  END`;

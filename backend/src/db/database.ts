import Database from 'better-sqlite3'
import path from 'path'
import { runMigrations } from './migrations'

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/repo2run.db')

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!db) {
    // Ensure directory exists
    const fs = require('fs')
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
  }
  return db
}

export function initDatabase(): void {
  const database = getDb()
  runMigrations(database)
  console.log(`[DB] Initialized at ${dbPath}`)
}

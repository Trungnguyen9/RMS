import mysql from 'mysql2/promise';
import { env } from './env.js';

export const pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z',
});

// Ép session MySQL về UTC để created_at/updated_at không lệch theo múi giờ máy chủ DB.
pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

/** Chạy SELECT, trả về mảng rows. */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Chạy INSERT/UPDATE/DELETE, trả về ResultSetHeader (insertId, affectedRows...). */
export async function execute(sql, params = []) {
  const [result] = await pool.query(sql, params);
  return result;
}

/**
 * Chạy nhiều thao tác SQL trong một transaction MySQL.
 * Truyền vào callback đối tượng tx = { conn, query, execute }.
 */
export async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const tx = {
      conn,
      async query(sql, params = []) {
        const [rows] = await conn.query(sql, params);
        return rows;
      },
      async execute(sql, params = []) {
        const [result] = await conn.query(sql, params);
        return result;
      },
    };
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (rollbackErr) {
      console.error('[db] rollback failed:', rollbackErr);
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function pingDb() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

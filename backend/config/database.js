import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const resolveCaCertificate = () => {
  const candidates = [
    process.env.DB_CA_PATH,
    process.env.NODE_ENV === 'production' ? '/etc/secrets/ca.pem' : './ca.pem',
    path.resolve(process.cwd(), 'ca.pem'),
    '/etc/secrets/ca.pem',
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = path.isAbsolute(candidate)
      ? candidate
      : path.resolve(process.cwd(), candidate);
    if (fs.existsSync(resolved)) {
      return fs.readFileSync(resolved, 'utf8');
    }
  }
  return null;
};

const caCert = resolveCaCertificate();

const sslConfig = caCert
  ? {
      ca: caCert,
      rejectUnauthorized: true,
    }
  : {
      rejectUnauthorized: true,
    };

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 25060,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'defaultdb',
  ssl: sslConfig,
  waitForConnections: true,
  connectionLimit: 5,
  maxIdle: 5,
  idleTimeout: 60000,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  decimalNumbers: true,
});

export const testDatabaseConnection = async () => {
  const connection = await pool.getConnection();
  try {
    await connection.query('SELECT 1 AS ok');
    return true;
  } finally {
    connection.release();
  }
};

export const closeDatabasePool = async () => {
  await pool.end();
};

export default pool;

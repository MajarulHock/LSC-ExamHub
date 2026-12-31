// ============================================================
// LSC ExamHub - Hostinger MySQL Pool Connector (mysql2/promise)
// Supports Hostinger-injected DATABASE_URL or root .env DB_* variables
// ============================================================

require('./backend/src/config/env');
const mysql = require('mysql2/promise');

const dbUrl = process.env.DATABASE_URL;
const pool = dbUrl
  ? mysql.createPool(dbUrl)
  : mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '3306', 10),
      user: process.env.DB_USERNAME || process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_DATABASE || process.env.DB_NAME || 'lsc_examhub',
      waitForConnections: true,
      connectionLimit: 10,
    });

// Test the connection
pool
  .query('SELECT 1')
  .then(() => console.log('Connected to MySQL'))
  .catch((err) => console.error('Connection error:', err.message || err));

module.exports = pool;

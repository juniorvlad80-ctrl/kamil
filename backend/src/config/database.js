const { Pool } = require('pg');
const logger = require('../utils/logger');

// Database configuration
const config = {
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  database: process.env.POSTGRES_DB || 'university_db',
  user: process.env.POSTGRES_USER || 'university_admin',
  password: process.env.POSTGRES_PASSWORD || 'secure_password',
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  connectionTimeoutMillis: 10000, // Return an error after 10 seconds if connection could not be established
  ssl: process.env.POSTGRES_SSL === 'true' ? { rejectUnauthorized: false } : false
};

// Create connection pool
const pool = new Pool(config);

// Pool event handlers
pool.on('connect', (client) => {
  logger.info('New database client connected');
});

pool.on('error', (err, client) => {
  logger.error('Unexpected database error:', err);
});

pool.on('remove', () => {
  logger.info('Database client removed from pool');
});

// Helper function to execute queries
const query = async (text, params) => {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    logger.debug('Executed query', { text, duration, rows: result.rowCount });
    return result;
  } catch (error) {
    logger.error('Database query error:', { text, error: error.message });
    throw error;
  }
};

// Helper function to get a client from the pool
const getClient = async () => {
  const client = await pool.connect();
  const originalQuery = client.query.bind(client);
  const originalRelease = client.release.bind(client);

  // Monkey patch the query method to log queries
  client.query = async (...args) => {
    const start = Date.now();
    try {
      const result = await originalQuery(...args);
      const duration = Date.now() - start;
      logger.debug('Client query executed', { duration, rows: result.rowCount });
      return result;
    } catch (error) {
      logger.error('Client query error:', error.message);
      throw error;
    }
  };

  // Track if the client has been released
  let released = false;
  client.release = () => {
    if (released) {
      logger.warn('Client already released - possible double release');
      return;
    }
    released = true;
    originalRelease();
  };

  return client;
};

// Test database connection
const testConnection = async () => {
  try {
    const result = await query('SELECT NOW() as current_time, version() as version');
    logger.info('Database connection successful', {
      time: result.rows[0].current_time,
      version: result.rows[0].version.split(' ')[0] + ' ' + result.rows[0].version.split(' ')[1]
    });
    return true;
  } catch (error) {
    logger.error('Database connection failed:', error.message);
    return false;
  }
};

// Graceful shutdown
const closePool = async () => {
  try {
    await pool.end();
    logger.info('Database pool closed');
  } catch (error) {
    logger.error('Error closing database pool:', error.message);
    throw error;
  }
};

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
  closePool
};

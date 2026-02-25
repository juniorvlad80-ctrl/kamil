const { query } = require('../config/database');
const logger = require('../utils/logger');

/**
 * Middleware to log actions to audit_log table
 */
const auditLog = (action, tableName = null) => {
  return async (req, res, next) => {
    // Store original json method
    const originalJson = res.json.bind(res);
    
    // Override json method to capture response
    res.json = function(data) {
      // Only log successful operations
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const userId = req.user?.id || null;
        const recordId = data?.data?.id || req.params.id || null;
        const ipAddress = req.ip || req.connection.remoteAddress;
        const userAgent = req.headers['user-agent'];
        
        // Log to database asynchronously
        query(
          `INSERT INTO audit_log (user_id, action, table_name, record_id, new_values, ip_address, user_agent)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            userId,
            action,
            tableName,
            recordId,
            JSON.stringify(req.body),
            ipAddress,
            userAgent
          ]
        ).catch(err => {
          logger.error('Failed to write audit log:', err);
        });
      }
      
      // Call original json method
      return originalJson(data);
    };
    
    next();
  };
};

/**
 * Log user login
 */
const logLogin = async (userId, ipAddress, userAgent, success = true) => {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, table_name, ip_address, user_agent, new_values)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        userId,
        success ? 'LOGIN' : 'LOGIN_FAILED',
        'users',
        ipAddress,
        userAgent,
        JSON.stringify({ success })
      ]
    );
    
    // Update last login time
    if (success) {
      await query(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
        [userId]
      );
    }
  } catch (error) {
    logger.error('Failed to log login:', error);
  }
};

/**
 * Log user logout
 */
const logLogout = async (userId, ipAddress, userAgent) => {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, table_name, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, 'LOGOUT', 'users', ipAddress, userAgent]
    );
  } catch (error) {
    logger.error('Failed to log logout:', error);
  }
};

/**
 * Log backup operations
 */
const logBackupOperation = async (userId, action, backupId, metadata = {}) => {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, table_name, record_id, new_values)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, action, 'backups', backupId, JSON.stringify(metadata)]
    );
  } catch (error) {
    logger.error('Failed to log backup operation:', error);
  }
};

/**
 * Log restore operations
 */
const logRestoreOperation = async (userId, action, restoreId, metadata = {}) => {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, table_name, record_id, new_values)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, action, 'restore_operations', restoreId, JSON.stringify(metadata)]
    );
  } catch (error) {
    logger.error('Failed to log restore operation:', error);
  }
};

module.exports = {
  auditLog,
  logLogin,
  logLogout,
  logBackupOperation,
  logRestoreOperation
};

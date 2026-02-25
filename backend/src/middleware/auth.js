const jwt = require('jsonwebtoken');
const config = require('../config/config');
const logger = require('../utils/logger');
const { query } = require('../config/database');

/**
 * Middleware to verify JWT token
 */
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'No token provided. Please login first.'
      });
    }
    
    const token = authHeader.substring(7);
    
    // Verify token
    const decoded = jwt.verify(token, config.jwt.secret);
    
    // Get user from database
    const result = await query(
      'SELECT id, username, email, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }
    
    const user = result.rows[0];
    
    // Check if user is active
    if (!user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'User account is deactivated'
      });
    }
    
    // Attach user to request
    req.user = user;
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please login again.'
      });
    }
    
    logger.error('Authentication error:', error);
    return res.status(500).json({
      success: false,
      message: 'Authentication failed'
    });
  }
};

/**
 * Middleware to check user roles
 * @param {string[]} allowedRoles - Array of allowed roles
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized. Please login first.'
      });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      logger.warn(`Access denied for user ${req.user.username} (${req.user.role}) to resource requiring ${allowedRoles.join(', ')}`);
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: ${allowedRoles.join(', ')}`
      });
    }
    
    next();
  };
};

/**
 * Optional authentication - attaches user if token is valid but doesn't reject if missing
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }
    
    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, config.jwt.secret);
    
    const result = await query(
      'SELECT id, username, email, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (result.rows.length > 0 && result.rows[0].is_active) {
      req.user = result.rows[0];
    }
    
    next();
  } catch (error) {
    // Ignore errors for optional auth
    next();
  }
};

/**
 * Check if user can create a specific role
 * NEW RULES:
 * - superadmin: can create all roles (superadmin, sysadmin, admin, teacher, student)
 * - admin: can create only teacher and student (cannot create other admins)
 * - sysadmin: can create admin, teacher, student (not superadmin/sysadmin)
 */
const canCreateRole = (targetRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Необходима авторизация'
      });
    }

    const userRole = req.user.role;
    
    // Superadmin - единственный кто может создавать всех, включая других админов
    if (userRole === 'superadmin') {
      return next();
    }
    
    // Sysadmin может создавать: admin, teacher, student (НЕ superadmin/sysadmin)
    if (userRole === 'sysadmin' && ['admin', 'teacher', 'student'].includes(targetRole)) {
      return next();
    }
    
    // Admin может создавать ТОЛЬКО: teacher, student (НЕ админов!)
    if (userRole === 'admin' && ['teacher', 'student'].includes(targetRole)) {
      return next();
    }
    
    return res.status(403).json({
      success: false,
      message: `У вас нет прав для создания пользователей с ролью: ${targetRole}`
    });
  };
};

/**
 * Check if user can manage users (create, edit, delete)
 * Only superadmin, sysadmin, and admin can manage users
 */
const canManageUsers = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Please login first.'
    });
  }
  
  if (['superadmin', 'sysadmin', 'admin'].includes(req.user.role)) {
    return next();
  }
  
  return res.status(403).json({
    success: false,
    message: 'Access denied. Only administrators can manage users.'
  });
};

/**
 * Check if user can manage grades
 * Only teachers and admins can manage grades
 */
const canManageGrades = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Please login first.'
    });
  }
  
  if (['superadmin', 'sysadmin', 'admin', 'teacher'].includes(req.user.role)) {
    return next();
  }
  
  return res.status(403).json({
    success: false,
    message: 'Access denied. Only teachers and administrators can manage grades.'
  });
};

/**
 * Check if user can manage backups
 * Only superadmin, sysadmin, and admin can manage backups
 */
const canManageBackups = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Please login first.'
    });
  }
  
  if (['superadmin', 'sysadmin', 'admin'].includes(req.user.role)) {
    return next();
  }
  
  return res.status(403).json({
    success: false,
    message: 'Access denied. Only administrators can manage backups.'
  });
};

/**
 * Check if teacher can manage grades for specific subject
 * Admins can manage all grades, teachers only for their assigned subjects
 */
const canManageGroupSubjectGrades = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Необходима авторизация'
    });
  }
  
  // Admins can manage all grades
  if (['superadmin', 'sysadmin', 'admin'].includes(req.user.role)) {
    return next();
  }
  
  // Teachers can only manage grades for their assigned subjects
  if (req.user.role === 'teacher') {
    const { subject_id } = req.body || req.query || req.params;
    
    if (!subject_id) {
      return res.status(400).json({
        success: false,
        message: 'Необходимо указать subject_id'
      });
    }
    
    try {
      // Check if teacher is assigned to this subject
      const result = await query(
        `SELECT id FROM subjects 
         WHERE id = $1 AND teacher_user_id = $2`,
        [subject_id, req.user.id]
      );
      
      if (result.rows.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'У вас нет прав для выставления оценок по этому предмету'
        });
      }
      
      return next();
    } catch (error) {
      logger.error('Error checking teacher assignment:', error);
      return res.status(500).json({
        success: false,
        message: 'Ошибка проверки прав доступа'
      });
    }
  }
  
  return res.status(403).json({
    success: false,
    message: 'Доступ запрещен. Только преподаватели и администраторы могут выставлять оценки.'
  });
};

module.exports = {
  authenticate,
  authorize,
  optionalAuth,
  canCreateRole,
  canManageUsers,
  canManageGrades,
  canManageBackups,
  canManageGroupSubjectGrades
};

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query } = require('../config/database');
const config = require('../config/config');
const logger = require('../utils/logger');
const { logLogin, logLogout } = require('../middleware/audit');
const { AppError } = require('../middleware/errorHandler');
const { verifyCaptcha } = require('../services/captchaService');

/**
 * Generate JWT token
 */
const generateToken = (userId, role) => {
  return jwt.sign(
    { userId, role },
    config.jwt.secret,
    { expiresIn: config.jwt.expire }
  );
};

/**
 * Generate refresh token
 */
const generateRefreshToken = (userId) => {
  return jwt.sign(
    { userId },
    config.jwt.secret,
    { expiresIn: config.jwt.refreshExpire }
  );
};

/**
 * Register new user
 */
const register = async (req, res, next) => {
  try {
    const { username, email, password, role = 'student' } = req.body;
    
    // Check if user is authorized to create users with specific roles
    if (role !== 'student' && (!req.user || !['superadmin', 'sysadmin', 'admin'].includes(req.user.role))) {
      throw new AppError('Not authorized to create user with this role', 403);
    }
    
    // Check if username or email already exists
    const existingUser = await query(
      'SELECT id FROM users WHERE username = $1 OR email = $2',
      [username, email]
    );
    
    if (existingUser.rows.length > 0) {
      throw new AppError('Username or email already exists', 400);
    }
    
    // Hash password
    const passwordHash = await bcrypt.hash(password, config.security.bcryptRounds);
    
    // Insert user
    const result = await query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, role, created_at`,
      [username, email, passwordHash, role]
    );
    
    const user = result.rows[0];
    
    logger.info(`New user registered: ${username} (${role})`);
    
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          createdAt: user.created_at
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Login user
 */
const login = async (req, res, next) => {
  try {
    const { username, password, captchaId, captchaAnswer } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];

    if (!captchaId || !captchaAnswer) {
      await logLogin(null, ipAddress, userAgent, false);
      throw new AppError('Captcha is required', 400);
    }

    const captchaResult = verifyCaptcha(captchaId, captchaAnswer);
    if (!captchaResult.valid) {
      await logLogin(null, ipAddress, userAgent, false);
      throw new AppError(captchaResult.error, 400);
    }
    
    // Get user from database
    const result = await query(
      'SELECT id, username, email, password_hash, role, is_active FROM users WHERE username = $1',
      [username]
    );
    
    if (result.rows.length === 0) {
      await logLogin(null, ipAddress, userAgent, false);
      throw new AppError('Invalid credentials', 401);
    }
    
    const user = result.rows[0];
    
    // Check if user is active
    if (!user.is_active) {
      await logLogin(user.id, ipAddress, userAgent, false);
      throw new AppError('Account is deactivated', 401);
    }
    
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    
    if (!isPasswordValid) {
      await logLogin(user.id, ipAddress, userAgent, false);
      throw new AppError('Invalid credentials', 401);
    }
    
    // Generate tokens
    const token = generateToken(user.id, user.role);
    const refreshToken = generateRefreshToken(user.id);
    
    // Log successful login
    await logLogin(user.id, ipAddress, userAgent, true);
    
    logger.info(`User logged in: ${username}`);
    
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        },
        token,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Logout user
 */
const logout = async (req, res, next) => {
  try {
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];
    
    await logLogout(req.user.id, ipAddress, userAgent);
    
    logger.info(`User logged out: ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Logout successful'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get current user profile
 */
const getProfile = async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, username, email, role, created_at, last_login, is_active
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );
    
    if (result.rows.length === 0) {
      throw new AppError('User not found', 404);
    }
    
    res.json({
      success: true,
      data: {
        user: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update user profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const { email, currentPassword, newPassword } = req.body;
    const updates = [];
    const values = [];
    let paramIndex = 1;
    
    // Update email if provided
    if (email) {
      updates.push(`email = $${paramIndex++}`);
      values.push(email);
    }
    
    // Update password if provided
    if (currentPassword && newPassword) {
      // Verify current password
      const result = await query(
        'SELECT password_hash FROM users WHERE id = $1',
        [req.user.id]
      );
      
      const isPasswordValid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
      
      if (!isPasswordValid) {
        throw new AppError('Current password is incorrect', 400);
      }
      
      // Hash new password
      const passwordHash = await bcrypt.hash(newPassword, config.security.bcryptRounds);
      updates.push(`password_hash = $${paramIndex++}`);
      values.push(passwordHash);
    }
    
    if (updates.length === 0) {
      throw new AppError('No updates provided', 400);
    }
    
    // Add user ID to values
    values.push(req.user.id);
    
    // Update user
    const updateResult = await query(
      `UPDATE users
       SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${paramIndex}
       RETURNING id, username, email, role, updated_at`,
      values
    );
    
    logger.info(`User profile updated: ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: updateResult.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Refresh access token
 */
const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      throw new AppError('Refresh token is required', 400);
    }
    
    // Verify refresh token
    const decoded = jwt.verify(refreshToken, config.jwt.secret);
    
    // Get user
    const result = await query(
      'SELECT id, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (result.rows.length === 0 || !result.rows[0].is_active) {
      throw new AppError('Invalid refresh token', 401);
    }
    
    const user = result.rows[0];
    
    // Generate new tokens
    const newToken = generateToken(user.id, user.role);
    const newRefreshToken = generateRefreshToken(user.id);
    
    res.json({
      success: true,
      data: {
        token: newToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  refreshToken
};

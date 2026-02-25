const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { authenticate, authorize, canManageUsers, canCreateRole } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { query } = require('../config/database');
const config = require('../config/config');

// Get all users (admin only)
router.get('/', authenticate, authorize('superadmin', 'sysadmin', 'admin'), asyncHandler(async (req, res) => {
  const result = await query('SELECT id, username, email, role, created_at, last_login, is_active FROM users ORDER BY created_at DESC');
  res.json({ success: true, data: { users: result.rows } });
}));

// Get single user
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const result = await query('SELECT id, username, email, role, created_at, last_login, is_active FROM users WHERE id = $1', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
  res.json({ success: true, data: { user: result.rows[0] } });
}));

// Create new user (admin only)
router.post('/', authenticate, canManageUsers, asyncHandler(async (req, res) => {
  const { username, email, password, role } = req.body;
  
  if (!username || !email || !password || !role) {
    throw new AppError('Missing required fields', 400);
  }
  
  // Check if user has permission to create this role
  const userRole = req.user.role;
  
  if (userRole === 'superadmin') {
    // Superadmin can create any role
  } else if (userRole === 'sysadmin' && ['superadmin', 'sysadmin'].includes(role)) {
    throw new AppError('You cannot create superadmin or sysadmin users', 403);
  } else if (userRole === 'admin' && !['teacher', 'student'].includes(role)) {
    throw new AppError('You can only create teacher or student users', 403);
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
     RETURNING id, username, email, role, created_at, is_active`,
    [username, email, passwordHash, role]
  );
  
  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: { user: result.rows[0] }
  });
}));

// Update user
router.put('/:id', authenticate, canManageUsers, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { email, role, is_active } = req.body;
  
  const updates = [];
  const values = [];
  let paramIndex = 1;
  
  if (email !== undefined) {
    updates.push(`email = $${paramIndex++}`);
    values.push(email);
  }
  
  if (role !== undefined) {
    // Check if user has permission to assign this role
    const userRole = req.user.role;
    
    if (userRole === 'superadmin') {
      // Superadmin can assign any role
    } else if (userRole === 'sysadmin' && ['superadmin', 'sysadmin'].includes(role)) {
      throw new AppError('You cannot assign superadmin or sysadmin role', 403);
    } else if (userRole === 'admin' && !['teacher', 'student'].includes(role)) {
      throw new AppError('You can only assign teacher or student role', 403);
    }
    
    updates.push(`role = $${paramIndex++}`);
    values.push(role);
  }
  
  if (is_active !== undefined) {
    updates.push(`is_active = $${paramIndex++}`);
    values.push(is_active);
  }
  
  if (updates.length === 0) {
    throw new AppError('No updates provided', 400);
  }
  
  values.push(id);
  
  const result = await query(
    `UPDATE users
     SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
     WHERE id = $${paramIndex}
     RETURNING id, username, email, role, is_active, updated_at`,
    values
  );
  
  if (result.rows.length === 0) {
    throw new AppError('User not found', 404);
  }
  
  res.json({
    success: true,
    message: 'User updated successfully',
    data: { user: result.rows[0] }
  });
}));

// Delete user
router.delete('/:id', authenticate, authorize('superadmin', 'sysadmin', 'admin'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  // Prevent deleting yourself
  if (parseInt(id) === req.user.id) {
    throw new AppError('You cannot delete your own account', 400);
  }
  
  const result = await query('DELETE FROM users WHERE id = $1 RETURNING id, username', [id]);
  
  if (result.rows.length === 0) {
    throw new AppError('User not found', 404);
  }
  
  res.json({
    success: true,
    message: 'User deleted successfully',
    data: { user: result.rows[0] }
  });
}));

module.exports = router;

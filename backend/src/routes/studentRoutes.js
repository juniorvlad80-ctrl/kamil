const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { studentValidators, queryValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');

// List students with pagination and search
router.get(
  '/',
  authenticate,
  queryValidators.pagination,
  queryValidators.search,
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, search, groupId, sortBy = 'enrollment_date', sortOrder = 'desc' } = req.query;
    const offset = (page - 1) * limit;

    let queryText = `
      SELECT u.id, u.username, u.email, s.student_number, s.group_id, 
             s.birthdate, s.enrollment_date, u.created_at,
             g.name as group_name
      FROM users u
      LEFT JOIN students s ON u.id = s.user_id
      LEFT JOIN groups g ON s.group_id = g.id
      WHERE u.role = 'student'
    `;
    const params = [];
    let paramIndex = 1;

    if (search) {
      queryText += ` AND (u.username ILIKE $${paramIndex} OR u.email ILIKE $${paramIndex} OR s.student_number ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (groupId) {
      queryText += ` AND s.group_id = $${paramIndex}`;
      params.push(groupId);
      paramIndex++;
    }

    const allowedSortFields = ['student_number', 'enrollment_date', 'birthdate'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'enrollment_date';
    queryText += ` ORDER BY s.${sortField} ${sortOrder === 'asc' ? 'ASC' : 'DESC'}`;
    queryText += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await query(queryText, params);

    const countResult = await query('SELECT COUNT(*) FROM users u WHERE u.role = \'student\'');
    const total = parseInt(countResult.rows[0].count);

    res.json({
      success: true,
      data: {
        students: result.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  })
);

// Get student by ID
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT u.id, u.username, u.email, u.role, s.student_number, s.group_id,
              s.birthdate, s.enrollment_date, u.created_at, u.is_active,
              g.name as group_name, g.year as group_year
       FROM users u
       LEFT JOIN students s ON u.id = s.user_id
       LEFT JOIN groups g ON s.group_id = g.id
       WHERE u.id = $1 AND u.role = 'student'`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    res.json({
      success: true,
      data: { student: result.rows[0] }
    });
  })
);

// Create student
router.post(
  '/',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  studentValidators.create,
  auditLog('CREATE_STUDENT', 'students'),
  asyncHandler(async (req, res) => {
    const { username, email, password, studentNumber, groupId, birthdate, enrollmentDate } = req.body;
    const bcrypt = require('bcrypt');
    const config = require('../config/config');

    // Create user with student data
    const passwordHash = await bcrypt.hash(password, config.security.bcryptRounds);

    // Create user first, then student record
    const client = await query.client || await require('../config/database').pool.connect();
    try {
      await client.query('BEGIN');

      // Create user
      const userResult = await client.query(
        `INSERT INTO users (username, email, password_hash, role)
         VALUES ($1, $2, $3, 'student')
         RETURNING id`,
        [username, email, passwordHash]
      );

      const userId = userResult.rows[0].id;

      // Create student record
      const studentResult = await client.query(
        `INSERT INTO students (user_id, student_number, group_id, birthdate, enrollment_date)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [userId, studentNumber, groupId, birthdate, enrollmentDate || new Date()]
      );

      await client.query('COMMIT');

      const result = await query(
        `SELECT u.id, u.username, u.email, u.role, s.student_number, s.group_id,
                s.birthdate, s.enrollment_date, u.created_at
         FROM users u
         LEFT JOIN students s ON u.id = s.user_id
         WHERE u.id = $1`,
        [userId]
      );

      res.status(201).json({
        success: true,
        message: 'Student created successfully',
        data: { student: result.rows[0] }
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      if (!query.client) client.release();
    }
  })
);

// Update student
router.put(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  studentValidators.update,
  auditLog('UPDATE_STUDENT', 'students'),
  asyncHandler(async (req, res) => {
    const { studentNumber, groupId, birthdate, email } = req.body;

    // Separate updates for users and students tables
    const userUpdates = [];
    const userValues = [];
    let userParamIndex = 1;

    if (email) {
      userUpdates.push(`email = $${userParamIndex++}`);
      userValues.push(email);
    }

    const studentUpdates = [];
    const studentValues = [];
    let studentParamIndex = 1;

    if (studentNumber) {
      studentUpdates.push(`student_number = $${studentParamIndex++}`);
      studentValues.push(studentNumber);
    }

    if (groupId !== undefined) {
      studentUpdates.push(`group_id = $${studentParamIndex++}`);
      studentValues.push(groupId);
    }

    if (birthdate) {
      studentUpdates.push(`birthdate = $${studentParamIndex++}`);
      studentValues.push(birthdate);
    }

    if (userUpdates.length === 0 && studentUpdates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No updates provided'
      });
    }

    const client = await query.client || await require('../config/database').pool.connect();
    try {
      await client.query('BEGIN');

      if (userUpdates.length > 0) {
        userValues.push(req.params.id);
        await client.query(
          `UPDATE users SET ${userUpdates.join(', ')} WHERE id = $${userParamIndex}`,
          userValues
        );
      }

      if (studentUpdates.length > 0) {
        // Check if student record exists for this user, if not, create a placeholder
        const checkStudent = await client.query('SELECT id FROM students WHERE user_id = $1', [req.params.id]);
        if (checkStudent.rows.length === 0) {
          const tempNumber = 'ST' + String(req.params.id).padStart(4, '0') + Math.floor(1000 + Math.random() * 9000);
          await client.query(
            `INSERT INTO students (user_id, student_number, birthdate, enrollment_date)
             VALUES ($1, $2, '2000-01-01', CURRENT_DATE)`,
            [req.params.id, tempNumber]
          );
        }

        studentValues.push(req.params.id);
        await client.query(
          `UPDATE students SET ${studentUpdates.join(', ')} WHERE user_id = $${studentParamIndex}`,
          studentValues
        );
      }

      await client.query('COMMIT');

      // Fetch updated student
      const result = await query(
        `SELECT u.id, u.username, u.email, u.role, s.student_number, s.group_id, s.birthdate, s.enrollment_date, u.created_at, u.is_active
         FROM users u
         LEFT JOIN students s ON u.id = s.user_id
         WHERE u.id = $1`,
        [req.params.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      res.json({
        success: true,
        message: 'Student updated successfully',
        data: { student: result.rows[0] }
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      if (!query.client) client.release();
    }
  })
);

// Delete student
router.delete(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin'),
  studentValidators.delete,
  auditLog('DELETE_STUDENT', 'students'),
  asyncHandler(async (req, res) => {
    // Delete student record first (due to FK), then user
    const client = await query.client || await require('../config/database').pool.connect();
    try {
      await client.query('BEGIN');

      // Delete from students first
      const studentResult = await client.query('DELETE FROM students WHERE user_id = $1 RETURNING user_id', [req.params.id]);

      if (studentResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      // Delete from users
      await client.query('DELETE FROM users WHERE id = $1 AND role = \'student\'', [req.params.id]);

      await client.query('COMMIT');

      res.json({
        success: true,
        message: 'Student deleted successfully'
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      if (!query.client) client.release();
    }
  })
);

module.exports = router;

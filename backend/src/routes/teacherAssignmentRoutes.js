const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');
const logger = require('../utils/logger');

// Get all teacher assignments
router.get(
  '/',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  asyncHandler(async (req, res) => {
    const { teacher_id, group_id, subject_id, is_active } = req.query;
    
    let sql = `
      SELECT 
        ta.*,
        u.username as teacher_name,
        g.name as group_name,
        s.name as subject_name,
        assigned_by_user.username as assigned_by_name
      FROM teacher_assignments ta
      JOIN users u ON ta.teacher_user_id = u.id
      JOIN groups g ON ta.group_id = g.id
      JOIN subjects s ON ta.subject_id = s.id
      LEFT JOIN users assigned_by_user ON ta.assigned_by = assigned_by_user.id
      WHERE 1=1
    `;
    
    const params = [];
    let paramIndex = 1;
    
    if (teacher_id) {
      sql += ` AND ta.teacher_user_id = $${paramIndex++}`;
      params.push(teacher_id);
    }
    
    if (group_id) {
      sql += ` AND ta.group_id = $${paramIndex++}`;
      params.push(group_id);
    }
    
    if (subject_id) {
      sql += ` AND ta.subject_id = $${paramIndex++}`;
      params.push(subject_id);
    }
    
    if (is_active !== undefined) {
      sql += ` AND ta.is_active = $${paramIndex++}`;
      params.push(is_active === 'true');
    }
    
    sql += ' ORDER BY ta.assigned_at DESC';
    
    const result = await query(sql, params);
    
    res.json({
      success: true,
      data: { assignments: result.rows }
    });
  })
);

// Get assignments for specific teacher
router.get(
  '/my-assignments',
  authenticate,
  authorize('teacher'),
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT 
        ta.*,
        g.name as group_name,
        g.year,
        s.name as subject_name,
        s.credits
      FROM teacher_assignments ta
      JOIN groups g ON ta.group_id = g.id
      JOIN subjects s ON ta.subject_id = s.id
      WHERE ta.teacher_user_id = $1 AND ta.is_active = true
      ORDER BY g.year, g.name, s.name`,
      [req.user.id]
    );
    
    res.json({
      success: true,
      data: { assignments: result.rows }
    });
  })
);

// Create teacher assignment
router.post(
  '/',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('CREATE_TEACHER_ASSIGNMENT', 'teacher_assignments'),
  asyncHandler(async (req, res) => {
    const { teacher_user_id, group_id, subject_id } = req.body;
    
    if (!teacher_user_id || !group_id || !subject_id) {
      return res.status(400).json({
        success: false,
        message: 'teacher_user_id, group_id и subject_id обязательны'
      });
    }
    
    // Check if assignment already exists
    const existing = await query(
      `SELECT id, is_active FROM teacher_assignments 
       WHERE teacher_user_id = $1 AND group_id = $2 AND subject_id = $3`,
      [teacher_user_id, group_id, subject_id]
    );
    
    if (existing.rows.length > 0) {
      if (existing.rows[0].is_active) {
        return res.status(400).json({
          success: false,
          message: 'Это назначение уже существует'
        });
      } else {
        // Reactivate existing assignment
        await query(
          `UPDATE teacher_assignments 
           SET is_active = true, assigned_by = $1, assigned_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [req.user.id, existing.rows[0].id]
        );
        
        logger.info(`Teacher assignment ${existing.rows[0].id} reactivated by ${req.user.username}`);
        
        return res.status(200).json({
          success: true,
          message: 'Назначение преподавателя активировано',
          data: { id: existing.rows[0].id }
        });
      }
    }
    
    const result = await query(
      `INSERT INTO teacher_assignments (teacher_user_id, group_id, subject_id, assigned_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [teacher_user_id, group_id, subject_id, req.user.id]
    );
    
    logger.info(`Teacher assignment created: teacher ${teacher_user_id} -> group ${group_id} -> subject ${subject_id}`);
    
    res.status(201).json({
      success: true,
      message: 'Преподаватель успешно назначен',
      data: { assignment: result.rows[0] }
    });
  })
);

// Deactivate teacher assignment
router.patch(
  '/:id/deactivate',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('DEACTIVATE_TEACHER_ASSIGNMENT', 'teacher_assignments'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    await query(
      'UPDATE teacher_assignments SET is_active = false WHERE id = $1',
      [id]
    );
    
    logger.info(`Teacher assignment ${id} deactivated by ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Назначение преподавателя деактивировано'
    });
  })
);

// Delete teacher assignment (hard delete)
router.delete(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('DELETE_TEACHER_ASSIGNMENT', 'teacher_assignments'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const result = await query(
      'DELETE FROM teacher_assignments WHERE id = $1 RETURNING *',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Назначение не найдено'
      });
    }
    
    logger.info(`Teacher assignment ${id} deleted by ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Назначение преподавателя удалено'
    });
  })
);

module.exports = router;

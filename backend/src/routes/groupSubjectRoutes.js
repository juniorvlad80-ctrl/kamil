const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');
const logger = require('../utils/logger');

// Get subjects for a specific group
router.get('/group/:groupId/subjects', authenticate, asyncHandler(async (req, res) => {
  const { groupId } = req.params;
  
  const result = await query(
    `SELECT 
      gs.id as assignment_id,
      s.*,
      gs.created_at as assigned_at,
      u.username as assigned_by_name
    FROM group_subjects gs
    JOIN subjects s ON gs.subject_id = s.id
    LEFT JOIN users u ON gs.created_by = u.id
    WHERE gs.group_id = $1
    ORDER BY s.name`,
    [groupId]
  );
  
  res.json({
    success: true,
    data: { subjects: result.rows }
  });
}));

// Get all group-subject assignments
router.get('/', authenticate, authorize('superadmin', 'sysadmin', 'admin'), asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT 
      gs.*,
      g.name as group_name,
      s.name as subject_name,
      s.code as subject_code,
      u.username as created_by_name
    FROM group_subjects gs
    JOIN groups g ON gs.group_id = g.id
    JOIN subjects s ON gs.subject_id = s.id
    LEFT JOIN users u ON gs.created_by = u.id
    ORDER BY g.name, s.name`
  );
  
  res.json({
    success: true,
    data: { assignments: result.rows }
  });
}));

// Assign subject to group
router.post('/', 
  authenticate, 
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('ASSIGN_SUBJECT_TO_GROUP', 'group_subjects'),
  asyncHandler(async (req, res) => {
    const { group_id, subject_id } = req.body;
    
    if (!group_id || !subject_id) {
      return res.status(400).json({
        success: false,
        message: 'group_id и subject_id обязательны'
      });
    }
    
    // Check if already exists
    const existing = await query(
      'SELECT id FROM group_subjects WHERE group_id = $1 AND subject_id = $2',
      [group_id, subject_id]
    );
    
    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Этот предмет уже привязан к этой группе'
      });
    }
    
    const result = await query(
      `INSERT INTO group_subjects (group_id, subject_id, created_by) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [group_id, subject_id, req.user.id]
    );
    
    logger.info(`Subject ${subject_id} assigned to group ${group_id} by ${req.user.username}`);
    
    res.status(201).json({
      success: true,
      message: 'Предмет привязан к группе',
      data: { assignment: result.rows[0] }
    });
  })
);

// Remove subject from group
router.delete('/:id',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('REMOVE_SUBJECT_FROM_GROUP', 'group_subjects'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const result = await query(
      'DELETE FROM group_subjects WHERE id = $1 RETURNING *',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Привязка не найдена'
      });
    }
    
    logger.info(`Subject removed from group: assignment ${id} by ${req.user.username}`);
    
    res.json({
      success: true,
      message: 'Предмет отвязан от группы'
    });
  })
);

module.exports = router;

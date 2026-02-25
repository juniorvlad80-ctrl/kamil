const express = require('express');
const router = express.Router();
const { authenticate, authorize, canManageGroupSubjectGrades } = require('../middleware/auth');
const { gradeValidators, queryValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');

// Get grades with filters
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 100, student_id, subject_id, group_id, grade_type } = req.query;
  const offset = (page - 1) * limit;
  
  let queryText = `
    SELECT 
      g.*,
      g.grade as grade_value,
      g.comment as notes,
      g.type as grade_type,
      u.student_number,
      u.username as student_name,
      sub.name as subject_name,
      sub.code as subject_code,
      t.username as teacher_name
    FROM grades g
    JOIN users u ON g.user_id = u.id
    JOIN subjects sub ON g.subject_id = sub.id
    LEFT JOIN users t ON g.created_by = t.id
    WHERE 1=1
  `;
  const params = [];
  let paramIndex = 1;
  
  if (student_id) { 
    queryText += ` AND g.user_id = $${paramIndex++}`; 
    params.push(student_id); 
  }
  if (subject_id) { 
    queryText += ` AND g.subject_id = $${paramIndex++}`; 
    params.push(subject_id); 
  }
  if (group_id) {
    // Filter by group through user's group_id
    queryText += ` AND u.group_id = $${paramIndex++}`; 
    params.push(group_id); 
  }
  if (grade_type) { 
    queryText += ` AND g.type = $${paramIndex++}`; 
    params.push(grade_type); 
  }
  
  queryText += ` ORDER BY g.date DESC, g.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit, offset);
  
  const result = await query(queryText, params);
  res.json({ success: true, data: { grades: result.rows } });
}));

// Create grade
router.post('/', 
  authenticate, 
  canManageGroupSubjectGrades,
  auditLog('CREATE_GRADE', 'grades'), 
  asyncHandler(async (req, res) => {
    const { student_id, user_id, subject_id, grade_value, grade_type = 'exam', date, notes } = req.body;
    
    // Support both student_id (old API) and user_id (new API)
    const studentUserId = user_id || student_id;
    
    if (!studentUserId || !subject_id || grade_value === undefined) {
      return res.status(400).json({
        success: false,
        message: 'user_id (or student_id), subject_id и grade_value обязательны'
      });
    }
    
    // Check if teacher has permission (if creating as teacher)
    if (req.user.role === 'teacher') {
      const subjectCheck = await query(
        'SELECT teacher_user_id FROM subjects WHERE id = $1',
        [subject_id]
      );
      
      if (subjectCheck.rows.length === 0 || subjectCheck.rows[0].teacher_user_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'У вас нет прав для выставления оценок по этому предмету'
        });
      }
    }
    
    const result = await query(
      `INSERT INTO grades (user_id, subject_id, grade, type, date, comment, created_by) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING *, grade as grade_value, comment as notes, type as grade_type`,
      [studentUserId, subject_id, grade_value, grade_type, date || new Date(), notes, req.user.id]
    );
    
    res.status(201).json({ 
      success: true, 
      message: 'Оценка создана', 
      data: { grade: result.rows[0] } 
    });
  })
);

// Update grade
router.put('/:id', 
  authenticate, 
  authorize('superadmin', 'sysadmin', 'admin', 'teacher'),
  auditLog('UPDATE_GRADE', 'grades'), 
  asyncHandler(async (req, res) => {
    const { grade_value, grade_type, date, notes, subject_id } = req.body;
    
    // Check permissions for teachers
    if (req.user.role === 'teacher') {
      // Get the grade's subject_id if not provided
      const gradeSubjectId = subject_id || (await query(
        'SELECT subject_id FROM grades WHERE id = $1',
        [req.params.id]
      )).rows[0]?.subject_id;
      
      if (gradeSubjectId) {
        const subjectCheck = await query(
          'SELECT teacher_user_id FROM subjects WHERE id = $1',
          [gradeSubjectId]
        );
        
        if (subjectCheck.rows.length === 0 || subjectCheck.rows[0].teacher_user_id !== req.user.id) {
          return res.status(403).json({
            success: false,
            message: 'У вас нет прав для редактирования этой оценки'
          });
        }
      }
    }
    
    const updates = [], values = [];
    let paramIndex = 1;
    
    if (grade_value !== undefined) { 
      updates.push(`grade = $${paramIndex++}`); 
      values.push(grade_value); 
    }
    if (grade_type) { 
      updates.push(`type = $${paramIndex++}`); 
      values.push(grade_type); 
    }
    if (date) { 
      updates.push(`date = $${paramIndex++}`); 
      values.push(date); 
    }
    if (notes !== undefined) { 
      updates.push(`comment = $${paramIndex++}`); 
      values.push(notes); 
    }
    
    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'Нет данных для обновления' });
    }
    
    values.push(req.params.id);
    const result = await query(
      `UPDATE grades SET ${updates.join(', ')} WHERE id = $${paramIndex} 
       RETURNING *, grade as grade_value, comment as notes, type as grade_type`, 
      values
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Оценка не найдена' });
    }
    
    res.json({ success: true, message: 'Оценка обновлена', data: { grade: result.rows[0] } });
  })
);

// Delete grade
router.delete('/:id', 
  authenticate, 
  authorize('superadmin', 'sysadmin', 'admin', 'teacher'), 
  auditLog('DELETE_GRADE', 'grades'), 
  asyncHandler(async (req, res) => {
    // For teachers, check if they have permission
    if (req.user.role === 'teacher') {
      const gradeCheck = await query(
        `SELECT g.subject_id 
         FROM grades g 
         WHERE g.id = $1`,
        [req.params.id]
      );
      
      if (gradeCheck.rows.length > 0) {
        const { subject_id } = gradeCheck.rows[0];
        const subjectCheck = await query(
          'SELECT teacher_user_id FROM subjects WHERE id = $1',
          [subject_id]
        );
        
        if (subjectCheck.rows.length === 0 || subjectCheck.rows[0].teacher_user_id !== req.user.id) {
          return res.status(403).json({
            success: false,
            message: 'У вас нет прав для удаления этой оценки'
          });
        }
      }
    }
    
    const result = await query('DELETE FROM grades WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Оценка не найдена' });
    }
    
    res.json({ success: true, message: 'Оценка удалена' });
  })
);

module.exports = router;

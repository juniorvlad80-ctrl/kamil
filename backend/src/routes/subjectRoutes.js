const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { subjectValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const { teacher_id, course } = req.query;
  
  let queryText = `
    SELECT s.*, u.username as teacher_name
    FROM subjects s
    LEFT JOIN users u ON s.teacher_user_id = u.id
    WHERE 1=1
  `;
  const params = [];
  let paramIndex = 1;
  
  if (teacher_id) {
    queryText += ` AND s.teacher_user_id = $${paramIndex++}`;
    params.push(teacher_id);
  }
  
  if (course) {
    queryText += ` AND s.course = $${paramIndex++}`;
    params.push(course);
  }
  
  queryText += ' ORDER BY s.course, s.semester, s.name';
  
  const result = await query(queryText, params);
  res.json({ success: true, data: { subjects: result.rows } });
}));

router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT s.*, u.username as teacher_name, u.email as teacher_email
     FROM subjects s
     LEFT JOIN users u ON s.teacher_user_id = u.id
     WHERE s.id = $1`,
    [req.params.id]
  );
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Предмет не найден' });
  res.json({ success: true, data: { subject: result.rows[0] } });
}));

router.post('/', authenticate, authorize('superadmin', 'sysadmin', 'admin'), subjectValidators.create, auditLog('CREATE_SUBJECT', 'subjects'), asyncHandler(async (req, res) => {
  const { name, code, teacher_user_id, credits, description, course, semester } = req.body;
  
  if (!name || !code) {
    return res.status(400).json({ success: false, message: 'name и code обязательны' });
  }
  
  const result = await query(
    `INSERT INTO subjects (name, code, teacher_user_id, credits, description, course, semester) 
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [name, code, teacher_user_id || null, credits || 3, description, course || 1, semester || 1]
  );
  res.status(201).json({ success: true, message: 'Предмет создан', data: { subject: result.rows[0] } });
}));

router.put('/:id', authenticate, authorize('superadmin', 'sysadmin', 'admin'), subjectValidators.update, auditLog('UPDATE_SUBJECT', 'subjects'), asyncHandler(async (req, res) => {
  const { name, code, teacher_user_id, credits, description, course, semester } = req.body;
  const updates = [];
  const values = [];
  let paramIndex = 1;
  
  if (name) { updates.push(`name = $${paramIndex++}`); values.push(name); }
  if (code) { updates.push(`code = $${paramIndex++}`); values.push(code); }
  if (teacher_user_id !== undefined) { updates.push(`teacher_user_id = $${paramIndex++}`); values.push(teacher_user_id); }
  if (credits !== undefined) { updates.push(`credits = $${paramIndex++}`); values.push(credits); }
  if (description !== undefined) { updates.push(`description = $${paramIndex++}`); values.push(description); }
  if (course !== undefined) { updates.push(`course = $${paramIndex++}`); values.push(course); }
  if (semester !== undefined) { updates.push(`semester = $${paramIndex++}`); values.push(semester); }
  
  if (updates.length === 0) return res.status(400).json({ success: false, message: 'Нет данных для обновления' });
  
  values.push(req.params.id);
  const result = await query(`UPDATE subjects SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`, values);
  
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Предмет не найден' });
  res.json({ success: true, message: 'Предмет обновлен', data: { subject: result.rows[0] } });
}));

router.delete('/:id', authenticate, authorize('superadmin', 'sysadmin'), auditLog('DELETE_SUBJECT', 'subjects'), asyncHandler(async (req, res) => {
  const result = await query('DELETE FROM subjects WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Предмет не найден' });
  res.json({ success: true, message: 'Предмет удален' });
}));

module.exports = router;

const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { groupValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const { query } = require('../config/database');

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT g.*, COUNT(s.id) as student_count 
     FROM groups g 
     LEFT JOIN students s ON g.id = s.group_id
     GROUP BY g.id 
     ORDER BY g.year DESC, g.name`
  );
  res.json({ success: true, data: { groups: result.rows } });
}));

router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM groups WHERE id = $1', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Group not found' });
  res.json({ success: true, data: { group: result.rows[0] } });
}));

router.post('/', authenticate, authorize('superadmin', 'sysadmin', 'admin'), groupValidators.create, auditLog('CREATE_GROUP', 'groups'), asyncHandler(async (req, res) => {
  const { name, year, course } = req.body;
  
  if (!name || !year) {
    return res.status(400).json({ success: false, message: 'name and year are required' });
  }
  
  const result = await query(
    'INSERT INTO groups (name, year, course) VALUES ($1, $2, $3) RETURNING *',
    [name, year, course || 1]
  );
  res.status(201).json({ success: true, message: 'Group created successfully', data: { group: result.rows[0] } });
}));

router.put('/:id', authenticate, authorize('superadmin', 'sysadmin', 'admin'), groupValidators.update, auditLog('UPDATE_GROUP', 'groups'), asyncHandler(async (req, res) => {
  const { name, year, course } = req.body;
  const updates = [];
  const values = [];
  let paramIndex = 1;
  
  if (name) { updates.push(`name = $${paramIndex++}`); values.push(name); }
  if (year !== undefined) { updates.push(`year = $${paramIndex++}`); values.push(year); }
  if (course !== undefined) { updates.push(`course = $${paramIndex++}`); values.push(course); }
  
  if (updates.length === 0) return res.status(400).json({ success: false, message: 'No updates provided' });
  
  values.push(req.params.id);
  const result = await query(`UPDATE groups SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`, values);
  
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Group not found' });
  res.json({ success: true, message: 'Group updated successfully', data: { group: result.rows[0] } });
}));

router.delete('/:id', authenticate, authorize('superadmin', 'sysadmin'), auditLog('DELETE_GROUP', 'groups'), asyncHandler(async (req, res) => {
  const result = await query('DELETE FROM groups WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Group not found' });
  res.json({ success: true, message: 'Group deleted successfully' });
}));

module.exports = router;

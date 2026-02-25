const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { backupValidators, queryValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const backupService = require('../services/backupService');
const logger = require('../utils/logger');

// List all backups
router.get(
  '/',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  queryValidators.pagination,
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, type, status, startDate, endDate } = req.query;
    
    const filters = {
      type,
      status,
      startDate,
      endDate,
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    };
    
    const backups = await backupService.listBackups(filters);
    
    res.json({
      success: true,
      data: {
        backups,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: backups.length
        }
      }
    });
  })
);

// Get backup by ID
router.get(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  asyncHandler(async (req, res) => {
    const backup = await backupService.getBackupById(req.params.id);
    
    res.json({
      success: true,
      data: { backup }
    });
  })
);

// Create logical dump
router.post(
  '/logical',
  authenticate,
  authorize('superadmin', 'sysadmin'),
  auditLog('CREATE_LOGICAL_BACKUP', 'backups'),
  asyncHandler(async (req, res) => {
    const { compress = true, encrypt = false, schemaOnly = false, dataOnly = false, tables } = req.body;
    
    logger.info(`User ${req.user.username} initiating logical dump`);
    
    const result = await backupService.createLogicalDump(req.user.id, {
      compress,
      encrypt,
      schemaOnly,
      dataOnly,
      tables
    });
    
    res.status(201).json({
      success: true,
      message: 'Logical dump created successfully',
      data: result
    });
  })
);

// DISABLED: Physical backup is dangerous and can corrupt the database
// Create physical backup
// router.post(
//   '/physical',
//   authenticate,
//   authorize('superadmin', 'sysadmin'),
//   auditLog('CREATE_PHYSICAL_BACKUP', 'backups'),
//   asyncHandler(async (req, res) => {
//     const { encrypt = false, checkpoint = 'fast' } = req.body;
//     
//     logger.info(`User ${req.user.username} initiating physical backup`);
//     
//     const result = await backupService.createPhysicalBackup(req.user.id, {
//       encrypt,
//       checkpoint
//     });
//     
//     res.status(201).json({
//       success: true,
//       message: 'Physical backup created successfully',
//       data: result
//     });
//   })
// );

// Verify backup
router.post(
  '/:id/verify',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  auditLog('VERIFY_BACKUP', 'backups'),
  asyncHandler(async (req, res) => {
    await backupService.verifyBackup(req.params.id);
    
    res.json({
      success: true,
      message: 'Backup verified successfully'
    });
  })
);

// Delete backup
router.delete(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin'),
  auditLog('DELETE_BACKUP', 'backups'),
  asyncHandler(async (req, res) => {
    await backupService.deleteBackup(req.params.id, req.user.id);
    
    res.json({
      success: true,
      message: 'Backup deleted successfully'
    });
  })
);

// Get backup statistics
router.get(
  '/stats/overview',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  asyncHandler(async (req, res) => {
    const { query } = require('../config/database');
    
    const stats = await query(`
      SELECT
        COUNT(*) as total_backups,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_backups,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_backups,
        SUM(CASE WHEN status = 'completed' THEN size ELSE 0 END) as total_size,
        MAX(started_at) as last_backup_time,
        AVG(EXTRACT(EPOCH FROM (finished_at - started_at))) as avg_duration_seconds
      FROM backups
      WHERE started_at >= NOW() - INTERVAL '30 days'
    `);
    
    res.json({
      success: true,
      data: stats.rows[0]
    });
  })
);

module.exports = router;

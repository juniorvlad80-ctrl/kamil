const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { backupValidators } = require('../middleware/validators');
const { asyncHandler } = require('../middleware/errorHandler');
const { auditLog } = require('../middleware/audit');
const restoreService = require('../services/restoreService');
const logger = require('../utils/logger');

// List restore operations
router.get(
  '/',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  asyncHandler(async (req, res) => {
    const { status, userId } = req.query;
    
    const restores = await restoreService.listRestoreOperations({ status, userId });
    
    res.json({
      success: true,
      data: { restores }
    });
  })
);

// Get restore operation by ID
router.get(
  '/:id',
  authenticate,
  authorize('superadmin', 'sysadmin', 'admin'),
  asyncHandler(async (req, res) => {
    const restore = await restoreService.getRestoreById(req.params.id);
    
    res.json({
      success: true,
      data: { restore }
    });
  })
);

// Restore from logical dump
router.post(
  '/logical',
  authenticate,
  authorize('superadmin', 'sysadmin'),
  backupValidators.restore,
  auditLog('RESTORE_LOGICAL', 'restore_operations'),
  asyncHandler(async (req, res) => {
    const { backupId, isDryRun = false, singleTransaction = true } = req.body;
    
    logger.info(`User ${req.user.username} initiating logical restore from backup ${backupId}`);
    
    const result = await restoreService.restoreLogicalDump(backupId, req.user.id, {
      isDryRun,
      singleTransaction
    });
    
    res.status(201).json({
      success: true,
      message: isDryRun ? 'Dry run completed successfully' : 'Restore initiated successfully',
      data: result
    });
  })
);

// DISABLED: Physical backup PITR restore is dangerous
// router.post(
//   '/pitr',
//   authenticate,
//   authorize('superadmin', 'sysadmin'),
//   backupValidators.restore,
//   auditLog('RESTORE_PITR', 'restore_operations'),
//   asyncHandler(async (req, res) => {
//     const { backupId, targetTime, targetLsn, isDryRun = false } = req.body;
//     
//     logger.info(`User ${req.user.username} initiating PITR restore from backup ${backupId}`);
//     
//     const result = await restoreService.restorePhysicalBackup(backupId, req.user.id, {
//       targetTime,
//       targetLsn,
//       isDryRun
//     });
//     
//     res.status(201).json({
//       success: true,
//       message: isDryRun ? 'Dry run completed successfully' : 'PITR restore instructions generated',
//       data: result
//     });
//   })
// );

// DISABLED: Simple physical backup restore is dangerous
// router.post(
//   '/physical',
//   authenticate,
//   authorize('superadmin', 'sysadmin'),
//   backupValidators.restore,
//   auditLog('RESTORE_PHYSICAL', 'restore_operations'),
//   asyncHandler(async (req, res) => {
//     const { backupId, isDryRun = false } = req.body;
//     
//     logger.info(`User ${req.user.username} initiating simple physical restore from backup ${backupId}`);
//     
//     if (!isDryRun) {
//       logger.warn('⚠️ DESTRUCTIVE OPERATION: Physical restore will replace entire database!');
//     }
//     
//     const result = await restoreService.restorePhysicalBackupSimple(backupId, req.user.id, {
//       isDryRun
//     });
//     
//     res.status(201).json({
//       success: true,
//       message: isDryRun ? 'Dry run completed successfully' : 'Physical restore completed successfully',
//       data: result
//     });
//   })
// );

module.exports = router;

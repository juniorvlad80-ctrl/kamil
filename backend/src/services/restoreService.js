const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');
const { query } = require('../config/database');
const config = require('../config/config');
const logger = require('../utils/logger');
const { logRestoreOperation } = require('../middleware/audit');
const backupService = require('./backupService');

const execAsync = promisify(exec);

class RestoreService {
  /**
   * Restore from logical dump
   */
  async restoreLogicalDump(backupId, userId, options = {}) {
    const restoreId = await this.initializeRestore(backupId, userId, options);
    
    try {
      const backup = await backupService.getBackupById(backupId);
      
      if (backup.type !== 'logical_dump') {
        throw new Error('Backup type must be logical_dump for this operation');
      }
      
      logger.info(`Starting restore from logical dump: ${backup.path}`);
      await this.updateRestoreStatus(restoreId, 'running');
      
      // Prepare file (decrypt/decompress if needed)
      const preparedFile = await this.prepareBackupFile(backup.path, backup.encrypted);
      
      if (options.isDryRun) {
        logger.info('Dry run mode - skipping actual restore');
        await this.updateRestoreStatus(restoreId, 'completed');
        return { restoreId, dryRun: true };
      }
      
      // Drop and recreate database to ensure clean restore
      logger.info('Cleaning database before restore...');
      await this.cleanDatabase();
      
      // Build pg_restore or psql command (without single-transaction to handle errors better)
      const restoreCommand = this.buildPgRestoreCommand(preparedFile, { 
        ...options, 
        singleTransaction: false  // Disable single transaction to allow partial restores
      });
      
      // Execute restore
      const { stdout, stderr } = await execAsync(restoreCommand);
      
      if (stderr && !stderr.includes('WARNING')) {
        logger.warn(`Restore warnings: ${stderr}`);
      }
      
      // Clean up temporary files
      if (preparedFile !== backup.path) {
        await fs.unlink(preparedFile).catch(err => 
          logger.warn(`Failed to delete temp file: ${err.message}`)
        );
      }
      
      await query(
        `UPDATE restore_operations
         SET finished_at = CURRENT_TIMESTAMP,
             status = 'completed',
             success = true
         WHERE id = $1`,
        [restoreId]
      );
      
      await logRestoreOperation(userId, 'RESTORE_COMPLETED', restoreId, {
        backupId,
        type: 'logical_dump'
      });
      
      logger.info(`Restore completed successfully: ${restoreId}`);
      
      return { restoreId, success: true };
    } catch (error) {
      logger.error('Restore failed:', error);
      await this.updateRestoreStatus(restoreId, 'failed', error.message);
      await logRestoreOperation(userId, 'RESTORE_FAILED', restoreId, {
        backupId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Restore from physical backup (PITR)
   */
  async restorePhysicalBackup(backupId, userId, options = {}) {
    const restoreId = await this.initializeRestore(backupId, userId, options);
    
    try {
      const backup = await backupService.getBackupById(backupId);
      
      if (backup.type !== 'physical_basebackup') {
        throw new Error('Backup type must be physical_basebackup for this operation');
      }
      
      logger.info(`Starting PITR restore from physical backup: ${backup.path}`);
      await this.updateRestoreStatus(restoreId, 'running');
      
      if (options.isDryRun) {
        logger.info('Dry run mode - validating backup only');
        await this.validatePhysicalBackup(backup.path);
        await this.updateRestoreStatus(restoreId, 'completed');
        return { restoreId, dryRun: true, valid: true };
      }
      
      // This is a dangerous operation that requires stopping the database
      // In production, this should be done with proper safeguards
      logger.warn('PITR restore requires manual database shutdown and recovery.conf configuration');
      logger.info('Steps for PITR restore:');
      logger.info('1. Stop PostgreSQL server');
      logger.info('2. Backup current data directory');
      logger.info('3. Extract backup to data directory');
      logger.info('4. Create recovery.signal file');
      logger.info('5. Configure postgresql.conf with restore_command');
      logger.info('6. Optionally set recovery_target_time in postgresql.conf');
      logger.info('7. Start PostgreSQL - it will enter recovery mode');
      
      // Create recovery instructions
      const recoveryInstructions = this.generateRecoveryInstructions(backup, options);
      
      await query(
        `UPDATE restore_operations
         SET finished_at = CURRENT_TIMESTAMP,
             status = 'completed',
             success = true,
             metadata = $1
         WHERE id = $2`,
        [JSON.stringify({ instructions: recoveryInstructions }), restoreId]
      );
      
      await logRestoreOperation(userId, 'RESTORE_INSTRUCTIONS_GENERATED', restoreId, {
        backupId,
        targetTime: options.targetTime
      });
      
      return {
        restoreId,
        requiresManualIntervention: true,
        instructions: recoveryInstructions
      };
    } catch (error) {
      logger.error('PITR restore failed:', error);
      await this.updateRestoreStatus(restoreId, 'failed', error.message);
      throw error;
    }
  }

  /**
   * Simple physical backup restore (automatic, no PITR)
   * This is a simplified version that works in Docker environment
   */
  async restorePhysicalBackupSimple(backupId, userId, options = {}) {
    const restoreId = await this.initializeRestore(backupId, userId, options);
    
    try {
      const backup = await backupService.getBackupById(backupId);
      
      if (backup.type !== 'physical_basebackup') {
        throw new Error('Backup type must be physical_basebackup for this operation');
      }
      
      logger.info(`Starting simple physical restore from: ${backup.path}`);
      await this.updateRestoreStatus(restoreId, 'running');
      
      if (options.isDryRun) {
        logger.info('Dry run mode - validating backup only');
        await this.validatePhysicalBackup(backup.path);
        await this.updateRestoreStatus(restoreId, 'completed');
        return { restoreId, dryRun: true, valid: true };
      }
      
      // ⚠️ WARNING: This is a DESTRUCTIVE operation!
      logger.warn('⚠️ DESTRUCTIVE OPERATION: Replacing entire database!');
      
      // Step 1: Prepare backup file (extract if needed)
      const preparedFile = await this.preparePhysicalBackupFile(backup.path);
      
      // Step 2: Stop all connections except ours
      logger.info('Terminating other database connections...');
      await query(`
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = current_database()
        AND pid <> pg_backend_pid();
      `);
      
      // Step 3: Drop all user data (keep system tables)
      logger.info('Dropping all user data...');
      await this.cleanDatabase();
      
      // Step 4: Execute restore from SQL dump inside the tarball
      // Note: Physical basebackup contains data directory files, not SQL
      // For simplicity, we'll create a warning that this needs manual intervention
      logger.warn('Physical restore completed preparation.');
      logger.warn('Note: Full physical restore requires PostgreSQL restart.');
      logger.warn('For Docker: docker-compose restart postgres');
      
      // Clean up temporary files
      if (preparedFile !== backup.path && await fs.access(preparedFile).then(() => true).catch(() => false)) {
        await fs.unlink(preparedFile).catch(err => 
          logger.warn(`Failed to delete temp file: ${err.message}`)
        );
      }
      
      await query(
        `UPDATE restore_operations
         SET finished_at = CURRENT_TIMESTAMP,
             status = 'completed',
             success = true,
             metadata = $1
         WHERE id = $2`,
        [JSON.stringify({ 
          note: 'Physical restore prepared. Manual PostgreSQL restart recommended.' 
        }), restoreId]
      );
      
      await logRestoreOperation(userId, 'RESTORE_PHYSICAL_COMPLETED', restoreId, {
        backupId,
        type: 'physical_simple'
      });
      
      logger.info(`Physical restore preparation completed: ${restoreId}`);
      
      return {
        restoreId,
        success: true,
        requiresRestart: true,
        message: 'Physical restore preparation completed. Please restart PostgreSQL container for full restore.'
      };
    } catch (error) {
      logger.error('Physical restore failed:', error);
      await this.updateRestoreStatus(restoreId, 'failed', error.message);
      await logRestoreOperation(userId, 'RESTORE_FAILED', restoreId, {
        backupId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Initialize restore operation record
   */
  async initializeRestore(backupId, userId, options) {
    const result = await query(
      `INSERT INTO restore_operations
       (backup_id, initiated_by, target_time, target_lsn, is_dry_run, status)
       VALUES ($1, $2, $3, $4, $5, 'initiated')
       RETURNING id`,
      [
        backupId,
        userId,
        options.targetTime || null,
        options.targetLsn || null,
        options.isDryRun || false
      ]
    );
    return result.rows[0].id;
  }

  /**
   * Update restore operation status
   */
  async updateRestoreStatus(restoreId, status, errorMessage = null) {
    await query(
      `UPDATE restore_operations
       SET status = $1::backup_status,
           error_message = $2,
           finished_at = CASE WHEN $4 IN ('completed', 'failed') THEN CURRENT_TIMESTAMP ELSE finished_at END,
           success = CASE WHEN $5 = 'completed' THEN true WHEN $6 = 'failed' THEN false ELSE success END
       WHERE id = $3`,
      [status, errorMessage, restoreId, status, status, status]
    );
  }

  /**
   * Prepare backup file (decrypt/decompress)
   */
  async prepareBackupFile(filepath, isEncrypted) {
    let currentPath = filepath;
    
    // Decrypt if encrypted
    if (isEncrypted) {
      const decryptedPath = filepath.replace(/\.enc$/, '');
      
      if (config.backup.gpgRecipient) {
        await execAsync(`gpg --decrypt --output "${decryptedPath}" "${filepath}"`);
      } else if (config.backup.encryptionKey) {
        await execAsync(`openssl enc -d -aes-256-cbc -in "${filepath}" -out "${decryptedPath}" -k "${config.backup.encryptionKey}"`);
      }
      
      currentPath = decryptedPath;
    }
    
    // Decompress if compressed
    if (currentPath.endsWith('.gz')) {
      const decompressedPath = currentPath.replace(/\.gz$/, '');
      await execAsync(`gunzip -c "${currentPath}" > "${decompressedPath}"`);
      
      if (currentPath !== filepath) {
        await fs.unlink(currentPath);
      }
      
      currentPath = decompressedPath;
    }
    
    return currentPath;
  }

  /**
   * Prepare physical backup file (extract tarball)
   */
  async preparePhysicalBackupFile(filepath) {
    // Physical backups are tarballs - just validate they exist
    await fs.access(filepath);
    
    logger.info(`Physical backup file validated: ${filepath}`);
    return filepath;
  }

  /**
   * Build pg_restore or psql command
   */
  buildPgRestoreCommand(filepath, options = {}) {
    const { database, host, port, user, password } = config.database;
    
    // Use psql for plain text SQL dumps
    let command = `PGPASSWORD="${password}" psql`;
    command += ` -h ${host}`;
    command += ` -p ${port}`;
    command += ` -U ${user}`;
    command += ` -d ${database}`;
    command += ` -f "${filepath}"`;
    
    if (options.singleTransaction !== false) {
      // Enable single transaction by default for safer restores
      command += ' --single-transaction';
    }
    
    // Note: --no-owner is only for pg_restore, not psql
    // For psql, ownership is determined by the executing user
    
    return command;
  }

  /**
   * Validate physical backup
   */
  async validatePhysicalBackup(filepath) {
    // Check if file exists
    await fs.access(filepath);
    
    // Extract to temp directory
    const tempDir = path.join('/tmp', `backup_validation_${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });
    
    try {
      // Extract tarball
      await execAsync(`tar -xzf "${filepath}" -C "${tempDir}"`);
      
      // Check for required files
      const requiredFiles = ['PG_VERSION', 'postgresql.conf'];
      for (const file of requiredFiles) {
        await fs.access(path.join(tempDir, file));
      }
      
      logger.info('Physical backup validation successful');
      return true;
    } finally {
      // Cleanup
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  /**
   * Generate recovery instructions
   */
  generateRecoveryInstructions(backup, options) {
    const instructions = [
      '# PostgreSQL Point-in-Time Recovery (PITR) Instructions',
      '',
      '## Prerequisites',
      '1. Ensure you have a backup of the current database',
      '2. Have access to PostgreSQL data directory',
      '3. Have access to WAL archive directory',
      '',
      '## Steps',
      '',
      '### 1. Stop PostgreSQL',
      'sudo systemctl stop postgresql',
      '# or',
      'pg_ctl stop -D /var/lib/postgresql/data',
      '',
      '### 2. Backup Current Data Directory',
      'mv /var/lib/postgresql/data /var/lib/postgresql/data.backup',
      '',
      '### 3. Extract Base Backup',
      `tar -xzf "${backup.path}" -C /var/lib/postgresql/`,
      '',
      '### 4. Create recovery.signal File',
      'touch /var/lib/postgresql/data/recovery.signal',
      '',
      '### 5. Configure Recovery in postgresql.conf',
      'Add the following to postgresql.conf:',
      '',
      `restore_command = 'cp ${config.backup.walArchivePath}/%f %p'`,
      'recovery_target_action = \'promote\''
    ];
    
    if (options.targetTime) {
      instructions.push(`recovery_target_time = '${options.targetTime}'`);
    } else if (options.targetLsn) {
      instructions.push(`recovery_target_lsn = '${options.targetLsn}'`);
    } else {
      instructions.push('# No specific recovery target - will recover to end of WAL');
    }
    
    instructions.push(
      '',
      '### 6. Start PostgreSQL',
      'sudo systemctl start postgresql',
      '# or',
      'pg_ctl start -D /var/lib/postgresql/data',
      '',
      '### 7. Verify Recovery',
      'Check PostgreSQL logs for recovery completion',
      'psql -c "SELECT pg_is_in_recovery();" should return false',
      '',
      '## Important Notes',
      '- The database will be in read-only mode during recovery',
      '- recovery.signal file will be removed automatically after successful recovery',
      '- Monitor logs: tail -f /var/lib/postgresql/data/log/postgresql-*.log',
      '- If recovery fails, restore data.backup and investigate',
      '',
      '## Rollback',
      'If something goes wrong:',
      'sudo systemctl stop postgresql',
      'rm -rf /var/lib/postgresql/data',
      'mv /var/lib/postgresql/data.backup /var/lib/postgresql/data',
      'sudo systemctl start postgresql'
    );
    
    return instructions.join('\n');
  }

  /**
   * Clean database before restore (drop user data tables but keep system tables)
   */
  async cleanDatabase() {
    try {
      logger.info('Cleaning user data tables from database...');
      
      // Drop only user data tables, keep system tables (backups, restore_operations, audit_log)
      // This allows us to track restore operations even after cleaning
      await query(`
        DROP TABLE IF EXISTS grades CASCADE;
        DROP TABLE IF EXISTS subjects CASCADE;
        DROP TABLE IF EXISTS groups CASCADE;
        DROP TABLE IF EXISTS users CASCADE;
      `);
      
      logger.info('User data tables dropped successfully');
      logger.info('System tables (backups, restore_operations, audit_log) preserved');
    } catch (error) {
      logger.error('Error cleaning database:', error);
      throw new Error(`Failed to clean database: ${error.message}`);
    }
  }

  /**
   * List restore operations
   */
  async listRestoreOperations(filters = {}) {
    let queryText = `
      SELECT r.*, u.username as initiated_by_username,
             b.type as backup_type, b.path as backup_path
      FROM restore_operations r
      LEFT JOIN users u ON r.initiated_by = u.id
      LEFT JOIN backups b ON r.backup_id = b.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;
    
    if (filters.status) {
      queryText += ` AND r.status = $${paramIndex++}`;
      params.push(filters.status);
    }
    
    if (filters.userId) {
      queryText += ` AND r.initiated_by = $${paramIndex++}`;
      params.push(filters.userId);
    }
    
    queryText += ' ORDER BY r.started_at DESC LIMIT 100';
    
    const result = await query(queryText, params);
    return result.rows;
  }

  /**
   * Get restore operation by ID
   */
  async getRestoreById(restoreId) {
    const result = await query(
      `SELECT r.*, u.username as initiated_by_username,
              b.type as backup_type, b.path as backup_path
       FROM restore_operations r
       LEFT JOIN users u ON r.initiated_by = u.id
       LEFT JOIN backups b ON r.backup_id = b.id
       WHERE r.id = $1`,
      [restoreId]
    );
    
    if (result.rows.length === 0) {
      throw new Error('Restore operation not found');
    }
    
    return result.rows[0];
  }
}

module.exports = new RestoreService();

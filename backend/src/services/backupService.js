const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { query, getClient } = require('../config/database');
const config = require('../config/config');
const logger = require('../utils/logger');
const { logBackupOperation } = require('../middleware/audit');

const execAsync = promisify(exec);

class BackupService {
  constructor() {
    this.backupPath = config.backup.path;
    this.walArchivePath = config.backup.walArchivePath;
    this.retentionDays = config.backup.retentionDays;
  }

  /**
   * Create logical dump using pg_dump
   */
  async createLogicalDump(userId, options = {}) {
    const backupId = await this.initializeBackup(userId, 'logical_dump');
    
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `logical_dump_${timestamp}.sql`;
      const filepath = path.join(this.backupPath, filename);
      
      // Ensure backup directory exists
      await fs.mkdir(this.backupPath, { recursive: true });
      
      // Build pg_dump command
      const dumpCommand = this.buildPgDumpCommand(filepath, options);
      
      logger.info(`Starting logical dump: ${filename}`);
      await this.updateBackupStatus(backupId, 'running');
      
      // Execute pg_dump
      const { stdout, stderr } = await execAsync(dumpCommand);
      
      if (stderr && !stderr.includes('WARNING')) {
        throw new Error(`pg_dump error: ${stderr}`);
      }
      
      // Get file stats
      const stats = await fs.stat(filepath);
      const checksum = await this.calculateChecksum(filepath);
      
      // Compress if requested
      let finalPath = filepath;
      let finalSize = stats.size;
      
      if (options.compress !== false) {
        finalPath = await this.compressFile(filepath);
        const compressedStats = await fs.stat(finalPath);
        finalSize = compressedStats.size;
        await fs.unlink(filepath); // Remove uncompressed file
      }
      
      // Encrypt if requested
      if (options.encrypt) {
        finalPath = await this.encryptFile(finalPath);
        const encryptedStats = await fs.stat(finalPath);
        finalSize = encryptedStats.size;
      }
      
      // Get database size
      const dbSize = await this.getDatabaseSize();
      const compressionRatio = ((1 - finalSize / dbSize) * 100).toFixed(2);
      
      // Calculate retention date
      const retentionUntil = new Date();
      retentionUntil.setDate(retentionUntil.getDate() + this.retentionDays);
      
      // Update backup record
      await query(
        `UPDATE backups
         SET finished_at = CURRENT_TIMESTAMP,
             status = 'completed',
             path = $1,
             size = $2,
             checksum = $3,
             database_size = $4,
             compression_ratio = $5,
             encrypted = $6,
             retention_until = $7
         WHERE id = $8`,
        [finalPath, finalSize, checksum, dbSize, compressionRatio, !!options.encrypt, retentionUntil, backupId]
      );
      
      await logBackupOperation(userId, 'BACKUP_COMPLETED', backupId, {
        type: 'logical_dump',
        size: finalSize,
        path: finalPath
      });
      
      logger.info(`Logical dump completed: ${path.basename(finalPath)} (${this.formatBytes(finalSize)})`);
      
      return {
        backupId,
        path: finalPath,
        size: finalSize,
        checksum,
        compressionRatio
      };
    } catch (error) {
      logger.error('Logical dump failed:', error);
      await this.updateBackupStatus(backupId, 'failed', error.message);
      await logBackupOperation(userId, 'BACKUP_FAILED', backupId, { error: error.message });
      throw error;
    }
  }

  /**
   * Create physical backup using pg_basebackup
   */
  async createPhysicalBackup(userId, options = {}) {
    const backupId = await this.initializeBackup(userId, 'physical_basebackup');
    
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dirname = `basebackup_${timestamp}`;
      const dirpath = path.join(this.backupPath, dirname);
      
      // Ensure backup directory exists
      await fs.mkdir(this.backupPath, { recursive: true });
      
      logger.info(`Starting physical backup: ${dirname}`);
      await this.updateBackupStatus(backupId, 'running');
      
      // Build pg_basebackup command
      const basebackupCommand = this.buildPgBasebackupCommand(dirpath, options);
      
      // Execute pg_basebackup
      const { stdout, stderr } = await execAsync(basebackupCommand);
      
      if (stderr && !stderr.includes('checkpoint')) {
        logger.warn(`pg_basebackup warnings: ${stderr}`);
      }
      
      // Calculate directory size
      const size = await this.getDirectorySize(dirpath);
      
      // Create tarball
      const tarPath = `${dirpath}.tar.gz`;
      await this.createTarball(dirpath, tarPath);
      
      // Get tarball stats
      const tarStats = await fs.stat(tarPath);
      const checksum = await this.calculateChecksum(tarPath);
      
      // Remove original directory
      await fs.rm(dirpath, { recursive: true, force: true });
      
      // Encrypt if requested
      let finalPath = tarPath;
      let finalSize = tarStats.size;
      
      if (options.encrypt) {
        finalPath = await this.encryptFile(tarPath);
        const encryptedStats = await fs.stat(finalPath);
        finalSize = encryptedStats.size;
      }
      
      // Get database size and WAL positions
      const dbSize = await this.getDatabaseSize();
      const walPosition = await this.getCurrentWALPosition();
      const compressionRatio = ((1 - finalSize / dbSize) * 100).toFixed(2);
      
      // Calculate retention date
      const retentionUntil = new Date();
      retentionUntil.setDate(retentionUntil.getDate() + this.retentionDays);
      
      // Update backup record
      await query(
        `UPDATE backups
         SET finished_at = CURRENT_TIMESTAMP,
             status = 'completed',
             path = $1,
             size = $2,
             checksum = $3,
             database_size = $4,
             compression_ratio = $5,
             encrypted = $6,
             retention_until = $7,
             wal_start_lsn = $8,
             wal_end_lsn = $9
         WHERE id = $10`,
        [finalPath, finalSize, checksum, dbSize, compressionRatio, !!options.encrypt, retentionUntil, 
          walPosition, walPosition, backupId]
      );
      
      await logBackupOperation(userId, 'BACKUP_COMPLETED', backupId, {
        type: 'physical_basebackup',
        size: finalSize,
        path: finalPath
      });
      
      logger.info(`Physical backup completed: ${path.basename(finalPath)} (${this.formatBytes(finalSize)})`);
      
      return {
        backupId,
        path: finalPath,
        size: finalSize,
        checksum,
        compressionRatio,
        walPosition
      };
    } catch (error) {
      logger.error('Physical backup failed:', error);
      await this.updateBackupStatus(backupId, 'failed', error.message);
      await logBackupOperation(userId, 'BACKUP_FAILED', backupId, { error: error.message });
      throw error;
    }
  }

  /**
   * Initialize backup record in database
   */
  async initializeBackup(userId, type) {
    const result = await query(
      `INSERT INTO backups (type, status, initiated_by, path)
       VALUES ($1, 'initiated', $2, '')
       RETURNING id`,
      [type, userId]
    );
    return result.rows[0].id;
  }

  /**
   * Update backup status
   */
  async updateBackupStatus(backupId, status, errorMessage = null) {
    await query(
      `UPDATE backups
       SET status = $1::backup_status, 
           error_message = $2, 
           finished_at = CASE WHEN $4 IN ('completed', 'failed') THEN CURRENT_TIMESTAMP ELSE finished_at END
       WHERE id = $3`,
      [status, errorMessage, backupId, status]
    );
  }

  /**
   * Build pg_dump command
   */
  buildPgDumpCommand(filepath, options = {}) {
    const { database, host, port, user, password } = config.database;
    
    let command = `PGPASSWORD="${password}" pg_dump`;
    command += ` -h ${host}`;
    command += ` -p ${port}`;
    command += ` -U ${user}`;
    command += ' -F p'; // Plain text format
    command += ` -f "${filepath}"`;
    
    if (options.schemaOnly) {
      command += ' --schema-only';
    }
    
    if (options.dataOnly) {
      command += ' --data-only';
    }
    
    if (options.tables) {
      options.tables.forEach(table => {
        command += ` -t ${table}`;
      });
    }
    
    command += ` ${database}`;
    
    return command;
  }

  /**
   * Build pg_basebackup command
   */
  buildPgBasebackupCommand(dirpath, options = {}) {
    const { host, port } = config.database;
    const { user, password } = config.backupUser;
    
    let command = `PGPASSWORD="${password}" pg_basebackup`;
    command += ` -h ${host}`;
    command += ` -p ${port}`;
    command += ` -U ${user}`;
    command += ` -D "${dirpath}"`;
    command += ' -F p'; // Plain format
    command += ' -X stream'; // Stream WAL
    command += ' -P'; // Progress
    command += ' -v'; // Verbose
    
    if (options.checkpoint === 'fast') {
      command += ' -c fast';
    }
    
    return command;
  }

  /**
   * Calculate file checksum (SHA256)
   */
  async calculateChecksum(filepath) {
    const fileBuffer = await fs.readFile(filepath);
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    return hashSum.digest('hex');
  }

  /**
   * Compress file using gzip
   */
  async compressFile(filepath) {
    const gzipPath = `${filepath}.gz`;
    await execAsync(`gzip -c "${filepath}" > "${gzipPath}"`);
    return gzipPath;
  }

  /**
   * Encrypt file using GPG or AES
   */
  async encryptFile(filepath) {
    const encryptedPath = `${filepath}.enc`;
    
    if (config.backup.gpgRecipient) {
      // Use GPG encryption
      await execAsync(`gpg --encrypt --recipient ${config.backup.gpgRecipient} --output "${encryptedPath}" "${filepath}"`);
    } else if (config.backup.encryptionKey) {
      // Use OpenSSL AES-256 encryption
      await execAsync(`openssl enc -aes-256-cbc -salt -in "${filepath}" -out "${encryptedPath}" -k "${config.backup.encryptionKey}"`);
    } else {
      throw new Error('No encryption method configured');
    }
    
    // Remove unencrypted file
    await fs.unlink(filepath);
    return encryptedPath;
  }

  /**
   * Create tarball from directory
   */
  async createTarball(dirpath, tarPath) {
    await execAsync(`tar -czf "${tarPath}" -C "${path.dirname(dirpath)}" "${path.basename(dirpath)}"`);
  }

  /**
   * Get database size
   */
  async getDatabaseSize() {
    const result = await query(
      'SELECT pg_database_size($1) as size',
      [config.database.database]
    );
    return parseInt(result.rows[0].size);
  }

  /**
   * Get current WAL position
   */
  async getCurrentWALPosition() {
    const result = await query('SELECT pg_current_wal_lsn() as lsn');
    return result.rows[0].lsn;
  }

  /**
   * Get directory size recursively
   */
  async getDirectorySize(dirpath) {
    let size = 0;
    const files = await fs.readdir(dirpath, { withFileTypes: true });
    
    for (const file of files) {
      const filepath = path.join(dirpath, file.name);
      if (file.isDirectory()) {
        size += await this.getDirectorySize(filepath);
      } else {
        const stats = await fs.stat(filepath);
        size += stats.size;
      }
    }
    
    return size;
  }

  /**
   * Format bytes to human-readable string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * List all backups with filters
   */
  async listBackups(filters = {}) {
    let queryText = `
      SELECT b.*, u.username as initiated_by_username
      FROM backups b
      LEFT JOIN users u ON b.initiated_by = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;
    
    if (filters.type) {
      queryText += ` AND b.type = $${paramIndex++}`;
      params.push(filters.type);
    }
    
    if (filters.status) {
      queryText += ` AND b.status = $${paramIndex++}`;
      params.push(filters.status);
    }
    
    if (filters.startDate) {
      queryText += ` AND b.started_at >= $${paramIndex++}`;
      params.push(filters.startDate);
    }
    
    if (filters.endDate) {
      queryText += ` AND b.started_at <= $${paramIndex++}`;
      params.push(filters.endDate);
    }
    
    queryText += ' ORDER BY b.started_at DESC';
    
    if (filters.limit) {
      queryText += ` LIMIT $${paramIndex++}`;
      params.push(filters.limit);
    }
    
    if (filters.offset) {
      queryText += ` OFFSET $${paramIndex++}`;
      params.push(filters.offset);
    }
    
    const result = await query(queryText, params);
    return result.rows;
  }

  /**
   * Get backup details by ID
   */
  async getBackupById(backupId) {
    const result = await query(
      `SELECT b.*, u.username as initiated_by_username
       FROM backups b
       LEFT JOIN users u ON b.initiated_by = u.id
       WHERE b.id = $1`,
      [backupId]
    );
    
    if (result.rows.length === 0) {
      throw new Error('Backup not found');
    }
    
    return result.rows[0];
  }

  /**
   * Delete backup
   */
  async deleteBackup(backupId, userId) {
    const backup = await this.getBackupById(backupId);
    
    try {
      // Delete backup file
      await fs.unlink(backup.path);
      logger.info(`Backup file deleted: ${backup.path}`);
    } catch (error) {
      logger.warn(`Failed to delete backup file: ${error.message}`);
    }
    
    // Delete backup record
    await query('DELETE FROM backups WHERE id = $1', [backupId]);
    
    await logBackupOperation(userId, 'BACKUP_DELETED', backupId, {
      path: backup.path
    });
    
    logger.info(`Backup deleted: ${backupId}`);
  }

  /**
   * Clean up old backups based on retention policy
   */
  async cleanupOldBackups() {
    const result = await query(
      `SELECT id, path
       FROM backups
       WHERE retention_until < CURRENT_DATE
       AND status = 'completed'`
    );
    
    let deletedCount = 0;
    
    for (const backup of result.rows) {
      try {
        await fs.unlink(backup.path);
        await query('DELETE FROM backups WHERE id = $1', [backup.id]);
        deletedCount++;
        logger.info(`Cleaned up old backup: ${backup.id}`);
      } catch (error) {
        logger.error(`Failed to cleanup backup ${backup.id}:`, error);
      }
    }
    
    logger.info(`Cleanup completed: ${deletedCount} backups removed`);
    return deletedCount;
  }

  /**
   * Verify backup integrity
   */
  async verifyBackup(backupId) {
    const backup = await this.getBackupById(backupId);
    
    await this.updateBackupStatus(backupId, 'verifying');
    
    try {
      // Check if file exists
      await fs.access(backup.path);
      
      // Verify checksum
      const currentChecksum = await this.calculateChecksum(backup.path);
      
      if (currentChecksum !== backup.checksum) {
        throw new Error('Checksum mismatch - backup may be corrupted');
      }
      
      await query(
        'UPDATE backups SET status = \'verified\' WHERE id = $1',
        [backupId]
      );
      
      logger.info(`Backup verified: ${backupId}`);
      return true;
    } catch (error) {
      await this.updateBackupStatus(backupId, 'failed', `Verification failed: ${error.message}`);
      logger.error(`Backup verification failed: ${backupId}`, error);
      throw error;
    }
  }
}

module.exports = new BackupService();

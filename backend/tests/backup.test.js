const backupService = require('../src/services/backupService');
const { query } = require('../src/config/database');

describe('Backup Service', () => {
  describe('formatBytes', () => {
    test('should format bytes correctly', () => {
      expect(backupService.formatBytes(0)).toBe('0 Bytes');
      expect(backupService.formatBytes(1024)).toBe('1 KB');
      expect(backupService.formatBytes(1048576)).toBe('1 MB');
      expect(backupService.formatBytes(1073741824)).toBe('1 GB');
    });
  });

  describe('buildPgDumpCommand', () => {
    test('should build correct pg_dump command', () => {
      const command = backupService.buildPgDumpCommand('/tmp/test.sql');
      expect(command).toContain('pg_dump');
      expect(command).toContain('-F p');
      expect(command).toContain('/tmp/test.sql');
    });

    test('should include schema-only flag when specified', () => {
      const command = backupService.buildPgDumpCommand('/tmp/test.sql', { schemaOnly: true });
      expect(command).toContain('--schema-only');
    });

    test('should include specific tables when specified', () => {
      const command = backupService.buildPgDumpCommand('/tmp/test.sql', { 
        tables: ['users', 'students'] 
      });
      expect(command).toContain('-t users');
      expect(command).toContain('-t students');
    });
  });

  describe('listBackups', () => {
    test('should list backups with filters', async () => {
      const backups = await backupService.listBackups({ 
        type: 'logical_dump',
        limit: 10 
      });
      expect(Array.isArray(backups)).toBe(true);
    });
  });
});

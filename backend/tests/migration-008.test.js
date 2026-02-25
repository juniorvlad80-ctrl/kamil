/**
 * Tests for Database Optimization Migration 008
 * These tests verify the new database structure after migration
 */

const { query, getClient } = require('../src/config/database');
const bcrypt = require('bcrypt');

describe('Migration 008 - Database Optimization', () => {
  let testUserId;
  let testGroupId;
  let testSubjectId;
  let testTeacherId;

  beforeAll(async () => {
    // Create test data
    const client = await getClient();
    
    try {
      await client.query('BEGIN');
      
      // Create test group with course
      const groupResult = await client.query(
        `INSERT INTO groups (name, year, course) VALUES ($1, $2, $3) RETURNING id`,
        ['TEST-GROUP-001', 2024, 1]
      );
      testGroupId = groupResult.rows[0].id;
      
      // Create test teacher
      const passwordHash = await bcrypt.hash('testpass123', 10);
      const teacherResult = await client.query(
        `INSERT INTO users (username, email, password_hash, role) 
         VALUES ($1, $2, $3, 'teacher') RETURNING id`,
        ['test_teacher', 'teacher@test.com', passwordHash]
      );
      testTeacherId = teacherResult.rows[0].id;
      
      // Create test subject with teacher, course, and semester
      const subjectResult = await client.query(
        `INSERT INTO subjects (name, code, teacher_user_id, course, semester, credits) 
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        ['Test Subject', 'TEST101', testTeacherId, 1, 1, 3]
      );
      testSubjectId = subjectResult.rows[0].id;
      
      // Create test student in users table (consolidated)
      const studentResult = await client.query(
        `INSERT INTO users (username, email, password_hash, role, student_number, group_id, birthdate, enrollment_date)
         VALUES ($1, $2, $3, 'student', $4, $5, $6, $7) RETURNING id`,
        ['test_student', 'student@test.com', passwordHash, 'ST999999', testGroupId, '2000-01-01', '2020-09-01']
      );
      testUserId = studentResult.rows[0].id;
      
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    // Cleanup test data
    const client = await getClient();
    
    try {
      await client.query('BEGIN');
      
      // Delete in correct order to avoid FK violations
      await client.query('DELETE FROM grades WHERE user_id = $1', [testUserId]);
      await client.query('DELETE FROM users WHERE id IN ($1, $2)', [testUserId, testTeacherId]);
      await client.query('DELETE FROM subjects WHERE id = $1', [testSubjectId]);
      await client.query('DELETE FROM groups WHERE id = $1', [testGroupId]);
      
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });

  describe('Table Structure', () => {
    test('should NOT have students table', async () => {
      const result = await query(
        `SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'students'
        )`
      );
      expect(result.rows[0].exists).toBe(false);
    });

    test('should NOT have teacher_assignments table', async () => {
      const result = await query(
        `SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'teacher_assignments'
        )`
      );
      expect(result.rows[0].exists).toBe(false);
    });

    test('should NOT have group_subjects table', async () => {
      const result = await query(
        `SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'group_subjects'
        )`
      );
      expect(result.rows[0].exists).toBe(false);
    });

    test('users table should have student fields', async () => {
      const result = await query(
        `SELECT column_name FROM information_schema.columns 
         WHERE table_name = 'users' 
         AND column_name IN ('student_number', 'group_id', 'birthdate', 'enrollment_date')`
      );
      expect(result.rows.length).toBe(4);
    });

    test('subjects table should have teacher_user_id, course, semester', async () => {
      const result = await query(
        `SELECT column_name FROM information_schema.columns 
         WHERE table_name = 'subjects' 
         AND column_name IN ('teacher_user_id', 'course', 'semester')`
      );
      expect(result.rows.length).toBe(3);
    });

    test('groups table should have course field', async () => {
      const result = await query(
        `SELECT column_name FROM information_schema.columns 
         WHERE table_name = 'groups' 
         AND column_name = 'course'`
      );
      expect(result.rows.length).toBe(1);
    });

    test('grades table should have user_id instead of student_id', async () => {
      const result = await query(
        `SELECT column_name FROM information_schema.columns 
         WHERE table_name = 'grades' 
         AND column_name IN ('user_id', 'student_id')`
      );
      
      const columns = result.rows.map(r => r.column_name);
      expect(columns).toContain('user_id');
      expect(columns).not.toContain('student_id');
    });

    test('grades table should NOT have group_id', async () => {
      const result = await query(
        `SELECT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = 'grades' 
          AND column_name = 'group_id'
        )`
      );
      expect(result.rows[0].exists).toBe(false);
    });
  });

  describe('Student Data in Users Table', () => {
    test('should create student with all fields in users table', async () => {
      const result = await query(
        `SELECT * FROM users WHERE id = $1`,
        [testUserId]
      );

      expect(result.rows.length).toBe(1);
      const student = result.rows[0];
      expect(student.role).toBe('student');
      expect(student.student_number).toBe('ST999999');
      expect(student.group_id).toBe(testGroupId);
      expect(student.birthdate).toBeDefined();
      expect(student.enrollment_date).toBeDefined();
    });

    test('should enforce unique student_number', async () => {
      const passwordHash = await bcrypt.hash('testpass123', 10);
      
      await expect(
        query(
          `INSERT INTO users (username, email, password_hash, role, student_number, group_id, birthdate)
           VALUES ($1, $2, $3, 'student', $4, $5, $6)`,
          ['test_student_2', 'student2@test.com', passwordHash, 'ST999999', testGroupId, '2000-01-01']
        )
      ).rejects.toThrow();
    });

    test('should allow NULL student_number for non-students', async () => {
      const passwordHash = await bcrypt.hash('testpass123', 10);
      
      const result = await query(
        `INSERT INTO users (username, email, password_hash, role)
         VALUES ($1, $2, $3, 'admin') RETURNING id, student_number`,
        ['test_admin', 'admin@test.com', passwordHash]
      );

      expect(result.rows[0].student_number).toBeNull();
      
      // Cleanup
      await query('DELETE FROM users WHERE id = $1', [result.rows[0].id]);
    });

    test('should query students directly from users table', async () => {
      const result = await query(
        `SELECT u.*, g.name as group_name
         FROM users u
         LEFT JOIN groups g ON u.group_id = g.id
         WHERE u.role = 'student' AND u.id = $1`,
        [testUserId]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].group_name).toBe('TEST-GROUP-001');
    });
  });

  describe('Subjects with Teacher Assignment', () => {
    test('should have subject with teacher assigned', async () => {
      const result = await query(
        `SELECT s.*, u.username as teacher_name
         FROM subjects s
         LEFT JOIN users u ON s.teacher_user_id = u.id
         WHERE s.id = $1`,
        [testSubjectId]
      );

      expect(result.rows.length).toBe(1);
      const subject = result.rows[0];
      expect(subject.teacher_user_id).toBe(testTeacherId);
      expect(subject.teacher_name).toBe('test_teacher');
      expect(subject.course).toBe(1);
      expect(subject.semester).toBe(1);
    });

    test('should allow filtering subjects by course', async () => {
      const result = await query(
        `SELECT * FROM subjects WHERE course = 1`
      );

      expect(result.rows.length).toBeGreaterThan(0);
      result.rows.forEach(subject => {
        expect(subject.course).toBe(1);
      });
    });

    test('should allow filtering subjects by teacher', async () => {
      const result = await query(
        `SELECT * FROM subjects WHERE teacher_user_id = $1`,
        [testTeacherId]
      );

      expect(result.rows.length).toBeGreaterThan(0);
      result.rows.forEach(subject => {
        expect(subject.teacher_user_id).toBe(testTeacherId);
      });
    });
  });

  describe('Groups with Course', () => {
    test('should have group with course field', async () => {
      const result = await query(
        `SELECT * FROM groups WHERE id = $1`,
        [testGroupId]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].course).toBe(1);
    });

    test('should count students in group correctly', async () => {
      const result = await query(
        `SELECT g.*, COUNT(u.id) as student_count
         FROM groups g
         LEFT JOIN users u ON g.id = u.group_id AND u.role = 'student'
         WHERE g.id = $1
         GROUP BY g.id`,
        [testGroupId]
      );

      expect(result.rows.length).toBe(1);
      expect(parseInt(result.rows[0].student_count)).toBeGreaterThan(0);
    });
  });

  describe('Grades with Direct User Reference', () => {
    let testGradeId;

    beforeAll(async () => {
      // Create test grade
      const result = await query(
        `INSERT INTO grades (user_id, subject_id, grade, type, date)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [testUserId, testSubjectId, 85.5, 'exam', new Date()]
      );
      testGradeId = result.rows[0].id;
    });

    afterAll(async () => {
      await query('DELETE FROM grades WHERE id = $1', [testGradeId]);
    });

    test('should create grade with user_id', async () => {
      const result = await query(
        `SELECT * FROM grades WHERE id = $1`,
        [testGradeId]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].user_id).toBe(testUserId);
    });

    test('should query grades with direct user join', async () => {
      const result = await query(
        `SELECT g.*, u.username, u.student_number, sub.name as subject_name
         FROM grades g
         JOIN users u ON g.user_id = u.id
         JOIN subjects sub ON g.subject_id = sub.id
         WHERE g.id = $1`,
        [testGradeId]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].username).toBe('test_student');
      expect(result.rows[0].student_number).toBe('ST999999');
      expect(result.rows[0].subject_name).toBe('Test Subject');
    });

    test('should filter grades by user group', async () => {
      const result = await query(
        `SELECT g.*
         FROM grades g
         JOIN users u ON g.user_id = u.id
         WHERE u.group_id = $1`,
        [testGroupId]
      );

      expect(result.rows.length).toBeGreaterThan(0);
    });

    test('should enforce foreign key for user_id', async () => {
      await expect(
        query(
          `INSERT INTO grades (user_id, subject_id, grade, type, date)
           VALUES ($1, $2, $3, $4, $5)`,
          [999999, testSubjectId, 90, 'exam', new Date()]
        )
      ).rejects.toThrow();
    });
  });

  describe('Performance Improvements', () => {
    test('should query student grades without double JOIN', async () => {
      const startTime = Date.now();
      
      const result = await query(
        `SELECT g.*, u.username, sub.name as subject_name
         FROM grades g
         JOIN users u ON g.user_id = u.id
         JOIN subjects sub ON g.subject_id = sub.id
         WHERE u.id = $1
         LIMIT 100`,
        [testUserId]
      );
      
      const queryTime = Date.now() - startTime;
      
      // Query should be fast (less than 100ms even with data)
      expect(queryTime).toBeLessThan(100);
    });

    test('should query teacher subjects directly', async () => {
      const startTime = Date.now();
      
      const result = await query(
        `SELECT * FROM subjects WHERE teacher_user_id = $1`,
        [testTeacherId]
      );
      
      const queryTime = Date.now() - startTime;
      
      // Direct query should be very fast
      expect(queryTime).toBeLessThan(50);
      expect(result.rows.length).toBeGreaterThan(0);
    });
  });
});

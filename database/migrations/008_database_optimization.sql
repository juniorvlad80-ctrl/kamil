-- ============================================
-- MIGRATION 008: Database Optimization
-- ============================================
-- This migration consolidates the database structure by:
-- 1. Merging students table into users table
-- 2. Removing teacher_assignments table (teacher → subject direct link)
-- 3. Removing group_subjects table (subjects have course/semester instead)
-- 4. Simplifying grades table (direct user_id link, removing group_id)
-- 5. Adding course/semester to subjects table
-- 6. Adding course to groups table
-- ============================================

BEGIN;

-- ============================================
-- STEP 1: ADD NEW COLUMNS
-- ============================================

-- Add course to groups table
ALTER TABLE groups ADD COLUMN IF NOT EXISTS course INTEGER;
UPDATE groups SET course = 1 WHERE year = 2024;
UPDATE groups SET course = 2 WHERE year = 2023;
UPDATE groups SET course = 3 WHERE year = 2022;
UPDATE groups SET course = 4 WHERE year = 2021;
COMMENT ON COLUMN groups.course IS 'Course number (1-4)';

-- Add student-specific columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS student_number VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS group_id INTEGER;
ALTER TABLE users ADD COLUMN IF NOT EXISTS birthdate DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS enrollment_date DATE;

-- Add foreign key constraint for group_id in users
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'users_group_id_fkey' 
        AND table_name = 'users'
    ) THEN
        ALTER TABLE users ADD CONSTRAINT users_group_id_fkey 
            FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL;
    END IF;
END $$;

COMMENT ON COLUMN users.student_number IS 'Student number (NULL for non-students)';
COMMENT ON COLUMN users.group_id IS 'Academic group ID (NULL for non-students)';
COMMENT ON COLUMN users.birthdate IS 'Birthdate (NULL for non-students)';
COMMENT ON COLUMN users.enrollment_date IS 'Enrollment date (NULL for non-students)';

-- Add teacher_user_id, course, and semester to subjects table
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS teacher_user_id INTEGER;
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS course INTEGER;
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS semester INTEGER;

-- Add foreign key for teacher_user_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'subjects_teacher_user_id_fkey' 
        AND table_name = 'subjects'
    ) THEN
        ALTER TABLE subjects ADD CONSTRAINT subjects_teacher_user_id_fkey 
            FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
END $$;

COMMENT ON COLUMN subjects.teacher_user_id IS 'Teacher who teaches this subject';
COMMENT ON COLUMN subjects.course IS 'Course number when this subject is taught (1-4)';
COMMENT ON COLUMN subjects.semester IS 'Semester when this subject is taught (1 or 2)';

-- Add user_id column to grades table (will replace student_id)
ALTER TABLE grades ADD COLUMN IF NOT EXISTS user_id INTEGER;

-- ============================================
-- STEP 2: MIGRATE DATA
-- ============================================

-- Migrate student data from students table to users table
UPDATE users u
SET 
    student_number = s.student_number,
    group_id = s.group_id,
    birthdate = s.birthdate,
    enrollment_date = s.enrollment_date
FROM students s
WHERE u.id = s.user_id AND u.role = 'student';

-- Migrate grades.student_id to grades.user_id
UPDATE grades g
SET user_id = s.user_id
FROM students s
WHERE g.student_id = s.id AND g.user_id IS NULL;

-- Try to assign one teacher per subject from teacher_assignments
-- Priority: most recent assignment for the subject
UPDATE subjects sub
SET teacher_user_id = (
    SELECT ta.teacher_user_id
    FROM teacher_assignments ta
    WHERE ta.subject_id = sub.id 
      AND ta.is_active = true
    ORDER BY ta.assigned_at DESC
    LIMIT 1
)
WHERE teacher_user_id IS NULL
  AND EXISTS (
    SELECT 1 FROM teacher_assignments ta 
    WHERE ta.subject_id = sub.id AND ta.is_active = true
  );

-- Set default course and semester for subjects based on group_subjects
-- We'll use the most common group's course
UPDATE subjects sub
SET 
    course = (
        SELECT COALESCE(MIN(g.course), 1)
        FROM group_subjects gs
        JOIN groups g ON gs.group_id = g.id
        WHERE gs.subject_id = sub.id
    ),
    semester = 1
WHERE course IS NULL;

-- Set default values for subjects without assignments
UPDATE subjects SET course = 1 WHERE course IS NULL;
UPDATE subjects SET semester = 1 WHERE semester IS NULL;

-- ============================================
-- STEP 3: ADD CONSTRAINTS AND VALIDATION
-- ============================================

-- Make user_id in grades NOT NULL after migration
ALTER TABLE grades ALTER COLUMN user_id SET NOT NULL;

-- Add constraint for student_number uniqueness (only for non-NULL values)
CREATE UNIQUE INDEX IF NOT EXISTS users_student_number_unique 
    ON users(student_number) 
    WHERE student_number IS NOT NULL;

-- Add check constraints for new columns
ALTER TABLE users ADD CONSTRAINT users_student_number_format 
    CHECK (student_number IS NULL OR student_number ~ '^[A-Z0-9]{6,20}$');

ALTER TABLE users ADD CONSTRAINT users_birthdate_valid 
    CHECK (birthdate IS NULL OR (birthdate < CURRENT_DATE AND birthdate > '1900-01-01'));

ALTER TABLE groups ADD CONSTRAINT groups_course_valid 
    CHECK (course IS NULL OR (course >= 1 AND course <= 4));

ALTER TABLE subjects ADD CONSTRAINT subjects_course_valid 
    CHECK (course IS NULL OR (course >= 1 AND course <= 4));

ALTER TABLE subjects ADD CONSTRAINT subjects_semester_valid 
    CHECK (semester IS NULL OR (semester >= 1 AND semester <= 2));

-- Add foreign key for grades.user_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'grades_user_id_fkey' 
        AND table_name = 'grades'
    ) THEN
        ALTER TABLE grades ADD CONSTRAINT grades_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;
END $$;

-- ============================================
-- STEP 4: UPDATE INDEXES
-- ============================================

-- Drop old indexes that reference deprecated columns
DROP INDEX IF EXISTS idx_grades_student;
DROP INDEX IF EXISTS idx_grades_composite;
DROP INDEX IF EXISTS idx_grades_group;
DROP INDEX IF EXISTS idx_grades_group_subject;

-- Create new optimized indexes
CREATE INDEX IF NOT EXISTS idx_grades_user ON grades(user_id);
CREATE INDEX IF NOT EXISTS idx_grades_user_subject ON grades(user_id, subject_id, date);
CREATE INDEX IF NOT EXISTS idx_users_student_number ON users(student_number) WHERE student_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_group_id ON users(group_id) WHERE group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_subjects_teacher ON subjects(teacher_user_id) WHERE teacher_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subjects_course_semester ON subjects(course, semester);

-- ============================================
-- STEP 5: DROP OLD COLUMNS AND TABLES
-- ============================================

-- Drop group_id from grades (no longer needed)
ALTER TABLE grades DROP COLUMN IF EXISTS group_id CASCADE;

-- Drop student_id from grades (replaced by user_id)
ALTER TABLE grades DROP COLUMN IF EXISTS student_id CASCADE;

-- Drop redundant tables
DROP TABLE IF EXISTS teacher_assignments CASCADE;
DROP TABLE IF EXISTS group_subjects CASCADE;
DROP TABLE IF EXISTS students CASCADE;

-- Drop old functions and triggers
DROP TRIGGER IF EXISTS check_teacher_role ON teacher_assignments;
DROP FUNCTION IF EXISTS validate_teacher_assignment();

-- ============================================
-- STEP 6: UPDATE COMMENTS
-- ============================================

COMMENT ON TABLE users IS 'System users with role-based access control. Student data is embedded in this table.';
COMMENT ON TABLE subjects IS 'Courses and subjects taught in the university with direct teacher assignment';
COMMENT ON TABLE grades IS 'Student grades and assessments with direct user reference';
COMMENT ON TABLE groups IS 'Academic groups/classes with course information';
COMMENT ON COLUMN grades.user_id IS 'Direct reference to user (student)';

-- ============================================
-- VERIFICATION
-- ============================================

DO $$
DECLARE
    users_count INTEGER;
    students_count INTEGER;
    subjects_count INTEGER;
    grades_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO users_count FROM users WHERE role = 'student';
    SELECT COUNT(*) INTO students_count FROM users WHERE student_number IS NOT NULL;
    SELECT COUNT(*) INTO subjects_count FROM subjects WHERE teacher_user_id IS NOT NULL;
    SELECT COUNT(*) INTO grades_count FROM grades WHERE user_id IS NOT NULL;
    
    RAISE NOTICE '===========================================';
    RAISE NOTICE 'DATABASE OPTIMIZATION COMPLETED';
    RAISE NOTICE '===========================================';
    RAISE NOTICE 'Statistics:';
    RAISE NOTICE '  Total student users: %', users_count;
    RAISE NOTICE '  Users with student_number: %', students_count;
    RAISE NOTICE '  Subjects with assigned teacher: %', subjects_count;
    RAISE NOTICE '  Total grades: %', grades_count;
    RAISE NOTICE '';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  ✓ Merged students table into users';
    RAISE NOTICE '  ✓ Removed teacher_assignments table';
    RAISE NOTICE '  ✓ Removed group_subjects table';
    RAISE NOTICE '  ✓ Simplified grades table';
    RAISE NOTICE '  ✓ Added course/semester to subjects';
    RAISE NOTICE '  ✓ Added course to groups';
    RAISE NOTICE '===========================================';
END $$;

COMMIT;

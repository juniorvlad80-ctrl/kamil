-- Migration: Teacher Assignments
-- Creates table for assigning teachers to groups and subjects

-- Create teacher_assignments table
CREATE TABLE IF NOT EXISTS teacher_assignments (
    id SERIAL PRIMARY KEY,
    teacher_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true,
    
    -- Prevent duplicate assignments
    UNIQUE(teacher_user_id, group_id, subject_id)
);

-- Function to validate teacher role
CREATE OR REPLACE FUNCTION validate_teacher_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.teacher_user_id AND role = 'teacher') THEN
        RAISE EXCEPTION 'User % is not a teacher', NEW.teacher_user_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to validate teacher on insert/update
DROP TRIGGER IF EXISTS check_teacher_role ON teacher_assignments;
CREATE TRIGGER check_teacher_role
    BEFORE INSERT OR UPDATE ON teacher_assignments
    FOR EACH ROW
    EXECUTE FUNCTION validate_teacher_assignment();

-- Create indexes for fast lookups
CREATE INDEX idx_teacher_assignments_teacher ON teacher_assignments(teacher_user_id) WHERE is_active = true;
CREATE INDEX idx_teacher_assignments_group ON teacher_assignments(group_id) WHERE is_active = true;
CREATE INDEX idx_teacher_assignments_subject ON teacher_assignments(subject_id) WHERE is_active = true;
CREATE INDEX idx_teacher_assignments_active ON teacher_assignments(is_active);

-- Add comments
COMMENT ON TABLE teacher_assignments IS 'Assigns teachers to specific groups and subjects';
COMMENT ON COLUMN teacher_assignments.teacher_user_id IS 'Teacher user ID';
COMMENT ON COLUMN teacher_assignments.group_id IS 'Group ID';
COMMENT ON COLUMN teacher_assignments.subject_id IS 'Subject ID';
COMMENT ON COLUMN teacher_assignments.assigned_by IS 'Admin who made the assignment';
COMMENT ON COLUMN teacher_assignments.is_active IS 'Whether assignment is currently active';

-- Remove teacher_user_id from subjects table as it's now in teacher_assignments
-- (Teachers can now teach multiple subjects in multiple groups)
ALTER TABLE subjects DROP COLUMN IF EXISTS teacher_user_id;

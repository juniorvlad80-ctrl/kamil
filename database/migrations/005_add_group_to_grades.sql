-- Migration: Add group_id to grades table
-- This simplifies permission checks for teachers

-- Add group_id column
ALTER TABLE grades ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE;

-- Update existing grades with group_id from students table
UPDATE grades g
SET group_id = s.group_id
FROM students s
WHERE g.student_id = s.id AND g.group_id IS NULL;

-- Make group_id NOT NULL after migration
ALTER TABLE grades ALTER COLUMN group_id SET NOT NULL;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_grades_group ON grades(group_id);

-- Add composite index for teacher permission checks
CREATE INDEX IF NOT EXISTS idx_grades_group_subject ON grades(group_id, subject_id);

COMMENT ON COLUMN grades.group_id IS 'Group ID for easier permission checks';

-- Migration: Add course and semester fields to subjects table
-- This allows subjects to be assigned to specific courses and semesters

-- Add course column
ALTER TABLE subjects 
ADD COLUMN IF NOT EXISTS course INTEGER;

-- Add semester column
ALTER TABLE subjects
ADD COLUMN IF NOT EXISTS semester INTEGER;

-- Add constraints for valid course and semester values
ALTER TABLE subjects 
ADD CONSTRAINT subject_course_valid CHECK (course >= 1 AND course <= 6);

ALTER TABLE subjects
ADD CONSTRAINT subject_semester_valid CHECK (semester >= 1 AND semester <= 2);

-- Set default values for existing subjects (course 1, semester 1)
UPDATE subjects 
SET course = 1, semester = 1
WHERE course IS NULL;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_subjects_course ON subjects(course);
CREATE INDEX IF NOT EXISTS idx_subjects_semester ON subjects(semester);

-- Add comments
COMMENT ON COLUMN subjects.course IS 'Course number (1-6: 1-4 bachelor, 5-6 master)';
COMMENT ON COLUMN subjects.semester IS 'Semester number (1 or 2)';

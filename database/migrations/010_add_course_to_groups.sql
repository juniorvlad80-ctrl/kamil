-- Migration: Add course field to groups table
-- This allows groups to have a course number (1-4 for bachelor's, 5-6 for master's)

-- Add course column
ALTER TABLE groups 
ADD COLUMN IF NOT EXISTS course INTEGER;

-- Add constraint for valid course values
ALTER TABLE groups 
ADD CONSTRAINT course_valid CHECK (course >= 1 AND course <= 6);

-- Update existing groups based on their names
-- CS-101, CS-102 -> course 1
-- MATH-101 -> course 1  
-- CS-201, CS-202 -> course 2
UPDATE groups 
SET course = CASE 
    WHEN name LIKE '%-101%' OR name LIKE '%-102%' THEN 1
    WHEN name LIKE '%-201%' OR name LIKE '%-202%' THEN 2
    WHEN name LIKE '%-301%' OR name LIKE '%-302%' THEN 3
    WHEN name LIKE '%-401%' OR name LIKE '%-402%' THEN 4
    ELSE 1
END
WHERE course IS NULL;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_groups_course ON groups(course);

-- Add comment
COMMENT ON COLUMN groups.course IS 'Course number (1-6: 1-4 bachelor, 5-6 master)';

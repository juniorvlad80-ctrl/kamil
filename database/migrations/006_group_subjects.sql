-- Migration: Add group_subjects table
-- This allows assigning subjects to specific groups

CREATE TABLE IF NOT EXISTS group_subjects (
    id SERIAL PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    
    -- Prevent duplicate assignments
    UNIQUE(group_id, subject_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_group_subjects_group ON group_subjects(group_id);
CREATE INDEX IF NOT EXISTS idx_group_subjects_subject ON group_subjects(subject_id);

-- Comments
COMMENT ON TABLE group_subjects IS 'Links subjects to groups - subjects are visible only for students in that group';
COMMENT ON COLUMN group_subjects.group_id IS 'Group ID';
COMMENT ON COLUMN group_subjects.subject_id IS 'Subject ID';
COMMENT ON COLUMN group_subjects.created_by IS 'User who created this link';

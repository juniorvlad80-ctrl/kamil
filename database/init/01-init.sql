-- Initialization script for University Backup System Database
-- This script creates the schema, tables, indexes, and initial data

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create enum types
CREATE TYPE user_role AS ENUM ('superadmin', 'sysadmin', 'admin', 'teacher', 'student');
CREATE TYPE backup_type AS ENUM ('logical_dump', 'physical_basebackup', 'wal_archive', 'incremental');
CREATE TYPE backup_status AS ENUM ('initiated', 'running', 'completed', 'failed', 'verifying', 'verified');
CREATE TYPE grade_type AS ENUM ('exam', 'midterm', 'quiz', 'homework', 'project', 'attendance');

-- Users table - stores all system users
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'student',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    CONSTRAINT username_min_length CHECK (LENGTH(username) >= 3),
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- Groups table - academic groups
CREATE TABLE groups (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    year INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT year_valid CHECK (year >= 2000 AND year <= 2100),
    CONSTRAINT name_not_empty CHECK (LENGTH(TRIM(name)) > 0)
);

-- Students table - student-specific data
CREATE TABLE students (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_number VARCHAR(20) UNIQUE NOT NULL,
    group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
    birthdate DATE NOT NULL,
    enrollment_date DATE DEFAULT CURRENT_DATE,
    CONSTRAINT student_number_format CHECK (student_number ~ '^[A-Z0-9]{6,20}$'),
    CONSTRAINT birthdate_valid CHECK (birthdate < CURRENT_DATE AND birthdate > '1900-01-01')
);

-- Subjects table - courses/subjects
CREATE TABLE subjects (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    teacher_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    credits INTEGER DEFAULT 3,
    description TEXT,
    course INTEGER DEFAULT 1,
    semester INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT credits_valid CHECK (credits >= 1 AND credits <= 10),
    CONSTRAINT code_format CHECK (code ~ '^[A-Z]{2,4}[0-9]{3,4}$')
);

-- Grades table - student grades
CREATE TABLE grades (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    grade DECIMAL(5,2) NOT NULL,
    type grade_type NOT NULL DEFAULT 'homework',
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    CONSTRAINT grade_range CHECK (grade >= 0 AND grade <= 100),
    CONSTRAINT date_not_future CHECK (date <= CURRENT_DATE)
);

-- Backups table - backup metadata and audit trail
CREATE TABLE backups (
    id SERIAL PRIMARY KEY,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP WITH TIME ZONE,
    type backup_type NOT NULL,
    path TEXT NOT NULL,
    size BIGINT,
    status backup_status NOT NULL DEFAULT 'initiated',
    checksum VARCHAR(64),
    initiated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    error_message TEXT,
    wal_start_lsn TEXT,
    wal_end_lsn TEXT,
    database_size BIGINT,
    compression_ratio DECIMAL(5,2),
    encrypted BOOLEAN DEFAULT false,
    retention_until DATE,
    metadata JSONB,
    CONSTRAINT size_positive CHECK (size IS NULL OR size >= 0),
    CONSTRAINT finished_after_started CHECK (finished_at IS NULL OR finished_at >= started_at)
);

-- Restore operations table - track restore operations
CREATE TABLE restore_operations (
    id SERIAL PRIMARY KEY,
    backup_id INTEGER REFERENCES backups(id) ON DELETE SET NULL,
    initiated_by INTEGER NOT NULL REFERENCES users(id),
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP WITH TIME ZONE,
    status backup_status NOT NULL DEFAULT 'initiated',
    target_time TIMESTAMP WITH TIME ZONE,
    target_lsn TEXT,
    is_dry_run BOOLEAN DEFAULT false,
    success BOOLEAN,
    error_message TEXT,
    recovery_target_name TEXT,
    metadata JSONB
);

-- Audit log table - track all critical operations
CREATE TABLE audit_log (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    table_name VARCHAR(100),
    record_id INTEGER,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_active ON users(is_active) WHERE is_active = true;

CREATE INDEX idx_students_user_id ON students(user_id);
CREATE INDEX idx_students_number ON students(student_number);
CREATE INDEX idx_students_group_id ON students(group_id);

CREATE INDEX idx_groups_year ON groups(year);
CREATE INDEX idx_groups_name ON groups(name);

CREATE INDEX idx_subjects_code ON subjects(code);
CREATE INDEX idx_subjects_teacher ON subjects(teacher_user_id);

CREATE INDEX idx_grades_student ON grades(student_id);
CREATE INDEX idx_grades_subject ON grades(subject_id);
CREATE INDEX idx_grades_date ON grades(date);
CREATE INDEX idx_grades_type ON grades(type);
CREATE INDEX idx_grades_composite ON grades(student_id, subject_id, date);

CREATE INDEX idx_backups_status ON backups(status);
CREATE INDEX idx_backups_type ON backups(type);
CREATE INDEX idx_backups_started_at ON backups(started_at DESC);
CREATE INDEX idx_backups_retention ON backups(retention_until) WHERE status = 'completed';

CREATE INDEX idx_restore_ops_backup ON restore_operations(backup_id);
CREATE INDEX idx_restore_ops_user ON restore_operations(initiated_by);
CREATE INDEX idx_restore_ops_started ON restore_operations(started_at DESC);

CREATE INDEX idx_audit_log_user ON audit_log(user_id);
CREATE INDEX idx_audit_log_table ON audit_log(table_name);
CREATE INDEX idx_audit_log_created ON audit_log(created_at DESC);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at triggers
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_grades_updated_at BEFORE UPDATE ON grades
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default superadmin user (password: Admin123!)
-- In production, change this immediately after first login
INSERT INTO users (username, email, password_hash, role) VALUES
('admin', 'admin@university.edu', '$2b$12$3N0Qd25LJC6kfVzKkDm/kOHny.GCRRgjfNE4/IIggB5aSj.Nkqe.2', 'superadmin');

-- Create backup user role with minimal permissions
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'backup_user') THEN
        CREATE ROLE backup_user WITH LOGIN PASSWORD 'backup_secure_password';
    END IF;
END
$$;

-- Grant minimal permissions to backup user
GRANT CONNECT ON DATABASE university_db TO backup_user;
GRANT USAGE ON SCHEMA public TO backup_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_user;
GRANT pg_read_all_data TO backup_user;

-- Grant replication privileges for physical backups
ALTER ROLE backup_user WITH REPLICATION;

COMMENT ON DATABASE university_db IS 'University Backup System Database - stores academic data and backup metadata';
COMMENT ON TABLE users IS 'System users with role-based access control';
COMMENT ON TABLE students IS 'Student-specific information linked to users table';
COMMENT ON TABLE groups IS 'Academic groups/classes';
COMMENT ON TABLE subjects IS 'Courses and subjects taught in the university';
COMMENT ON TABLE grades IS 'Student grades and assessments';
COMMENT ON TABLE backups IS 'Backup metadata and audit trail for all backup operations';
COMMENT ON TABLE restore_operations IS 'Track all restore operations including PITR';
COMMENT ON TABLE audit_log IS 'Audit trail for all critical operations';

-- Seed data for production
-- This script creates the initial superadmin user

-- Insert superadmin user (password: Admin123!)
-- This is the only user created by default
-- Superadmin can create other admins, who can then create teachers and students
INSERT INTO users (username, email, password_hash, role) VALUES
('superadmin', 'superadmin@university.edu', '$2b$12$3N0Qd25LJC6kfVzKkDm/kOHny.GCRRgjfNE4/IIggB5aSj.Nkqe.2', 'superadmin');

-- Insert sample groups (can be used by admins to assign students)
INSERT INTO groups (name, year) VALUES
('CS-101', 2024),
('CS-102', 2024),
('CS-201', 2023),
('CS-202', 2023),
('MATH-101', 2024);

-- Verify data insertion
DO $$
DECLARE
    user_count INTEGER;
    group_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM users;
    SELECT COUNT(*) INTO group_count FROM groups;
    
    RAISE NOTICE 'Initial data seeding completed:';
    RAISE NOTICE '  Users: %', user_count;
    RAISE NOTICE '  Groups: %', group_count;
    RAISE NOTICE '';
    RAISE NOTICE 'Default superadmin credentials:';
    RAISE NOTICE '  Username: superadmin';
    RAISE NOTICE '  Password: Admin123!';
END $$;

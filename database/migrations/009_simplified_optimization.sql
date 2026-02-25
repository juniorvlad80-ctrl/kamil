-- ============================================
-- MIGRATION 009: Simplified Database Optimization
-- ============================================
-- Оптимизация структуры БД:
-- 1. Объединение students в users
-- 2. Замена student_id на user_id в grades
-- 3. Удаление избыточной таблицы students
-- ============================================

BEGIN;

-- ============================================
-- STEP 1: Добавить новые колонки в users
-- ============================================

ALTER TABLE users ADD COLUMN IF NOT EXISTS student_number VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS group_id INTEGER;
ALTER TABLE users ADD COLUMN IF NOT EXISTS birthdate DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS enrollment_date DATE;

-- Добавить FK для group_id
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

-- Комментарии
COMMENT ON COLUMN users.student_number IS 'Номер студенческого билета (NULL для нестудентов)';
COMMENT ON COLUMN users.group_id IS 'ID академической группы (NULL для нестудентов)';
COMMENT ON COLUMN users.birthdate IS 'Дата рождения (NULL для нестудентов)';
COMMENT ON COLUMN users.enrollment_date IS 'Дата зачисления (NULL для нестудентов)';

-- ============================================
-- STEP 2: Добавить user_id в grades
-- ============================================

ALTER TABLE grades ADD COLUMN IF NOT EXISTS user_id INTEGER;

-- ============================================
-- STEP 3: Мигрировать данные
-- ============================================

-- Мигрировать данные студентов из students в users
UPDATE users u
SET 
    student_number = s.student_number,
    group_id = s.group_id,
    birthdate = s.birthdate,
    enrollment_date = s.enrollment_date
FROM students s
WHERE u.id = s.user_id AND u.role = 'student';

-- Мигрировать grades.student_id в grades.user_id
UPDATE grades g
SET user_id = s.user_id
FROM students s
WHERE g.student_id = s.id AND g.user_id IS NULL;

-- ============================================
-- STEP 4: Добавить ограничения
-- ============================================

-- Сделать user_id обязательным после миграции
ALTER TABLE grades ALTER COLUMN user_id SET NOT NULL;

-- Уникальность student_number
CREATE UNIQUE INDEX IF NOT EXISTS users_student_number_unique 
    ON users(student_number) 
    WHERE student_number IS NOT NULL;

-- Проверочные ограничения
ALTER TABLE users ADD CONSTRAINT users_student_number_format 
    CHECK (student_number IS NULL OR student_number ~ '^[A-Z0-9]{6,20}$');

ALTER TABLE users ADD CONSTRAINT users_birthdate_valid 
    CHECK (birthdate IS NULL OR (birthdate < CURRENT_DATE AND birthdate > '1900-01-01'));

-- FK для grades.user_id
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
-- STEP 5: Обновить индексы
-- ============================================

-- Удалить старые индексы
DROP INDEX IF EXISTS idx_grades_student;
DROP INDEX IF EXISTS idx_grades_composite;
DROP INDEX IF EXISTS idx_students_user_id;
DROP INDEX IF EXISTS idx_students_number;
DROP INDEX IF EXISTS idx_students_group_id;

-- Создать новые оптимизированные индексы
CREATE INDEX IF NOT EXISTS idx_grades_user ON grades(user_id);
CREATE INDEX IF NOT EXISTS idx_grades_user_subject ON grades(user_id, subject_id, date);
CREATE INDEX IF NOT EXISTS idx_users_student_number ON users(student_number) WHERE student_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_group_id ON users(group_id) WHERE group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active) WHERE is_active = true;

-- ============================================
-- STEP 6: Удалить старые колонки и таблицы
-- ============================================

-- Удалить старую колонку student_id из grades
ALTER TABLE grades DROP COLUMN IF EXISTS student_id CASCADE;

-- Удалить избыточную таблицу students
DROP TABLE IF EXISTS students CASCADE;

-- ============================================
-- STEP 7: Обновить комментарии
-- ============================================

COMMENT ON TABLE users IS 'Системные пользователи с RBAC. Данные студентов встроены в эту таблицу.';
COMMENT ON TABLE grades IS 'Оценки студентов с прямой ссылкой на users';
COMMENT ON COLUMN grades.user_id IS 'Прямая ссылка на пользователя (студента)';

-- ============================================
-- Проверка
-- ============================================

DO $$
DECLARE
    users_count INTEGER;
    students_count INTEGER;
    grades_count INTEGER;
    subjects_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO users_count FROM users WHERE role = 'student';
    SELECT COUNT(*) INTO students_count FROM users WHERE student_number IS NOT NULL;
    SELECT COUNT(*) INTO grades_count FROM grades WHERE user_id IS NOT NULL;
    SELECT COUNT(*) INTO subjects_count FROM subjects WHERE teacher_user_id IS NOT NULL;
    
    RAISE NOTICE '===========================================';
    RAISE NOTICE 'ОПТИМИЗАЦИЯ БД ЗАВЕРШЕНА';
    RAISE NOTICE '===========================================';
    RAISE NOTICE 'Статистика:';
    RAISE NOTICE '  Студентов (role=student): %', users_count;
    RAISE NOTICE '  Пользователей с student_number: %', students_count;
    RAISE NOTICE '  Оценок: %', grades_count;
    RAISE NOTICE '  Предметов с назначенным преподавателем: %', subjects_count;
    RAISE NOTICE '';
    RAISE NOTICE 'Изменения:';
    RAISE NOTICE '  ✓ Таблица students объединена с users';
    RAISE NOTICE '  ✓ Таблица grades использует user_id вместо student_id';
    RAISE NOTICE '  ✓ Удалена избыточная таблица students';
    RAISE NOTICE '  ✓ Обновлены индексы для оптимизации';
    RAISE NOTICE '===========================================';
END $$;

COMMIT;

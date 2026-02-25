-- Migration: Remove subject code format constraint
-- Validation will be handled by backend validators only
-- This fixes issues with PostgreSQL locale 'C' not supporting Cyrillic in regex patterns

-- Drop constraint - backend validators.js will handle validation
ALTER TABLE subjects DROP CONSTRAINT IF EXISTS code_format;

-- Note: Code format validation now handled in backend/src/middleware/validators.js
-- Pattern: ^[A-ZА-ЯЁ]{2,4}[0-9]{3,4}$ (2-4 uppercase letters + 3-4 digits)

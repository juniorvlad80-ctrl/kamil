const { body, param, query, validationResult } = require('express-validator');

/**
 * Middleware to handle validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    console.error('Validation errors payload:', req.body);
    console.error('Validation errors details:', errors.array().map(err => ({ field: err.path, msg: err.msg, val: err.value })));
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path,
        message: err.msg,
        value: err.value
      }))
    });
  }

  next();
};

// User validators
const userValidators = {
  register: [
    body('username')
      .trim()
      .isLength({ min: 3, max: 50 })
      .withMessage('Username must be between 3 and 50 characters')
      .matches(/^[a-zA-Z0-9_-]+$/)
      .withMessage('Username can only contain letters, numbers, underscores and hyphens'),
    body('email')
      .trim()
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),
    body('role')
      .optional()
      .isIn(['superadmin', 'sysadmin', 'admin', 'teacher', 'student'])
      .withMessage('Invalid role'),
    handleValidationErrors
  ],

  login: [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
    handleValidationErrors
  ],

  updateProfile: [
    body('email')
      .optional()
      .trim()
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    body('currentPassword')
      .optional()
      .notEmpty()
      .withMessage('Current password is required when changing password'),
    body('newPassword')
      .optional()
      .isLength({ min: 8 })
      .withMessage('New password must be at least 8 characters')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Password must contain at least one lowercase, uppercase letter, and number'),
    handleValidationErrors
  ]
};

// Student validators
const studentValidators = {
  create: [
    body('username').trim().isLength({ min: 3, max: 50 }).withMessage('Username required'),
    body('email').trim().isEmail().withMessage('Valid email required').normalizeEmail(),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('studentNumber')
      .trim()
      .matches(/^[A-Z0-9]{6,20}$/)
      .withMessage('Student number must be 6-20 uppercase letters/numbers'),
    body('groupId').optional().isInt({ min: 1 }).withMessage('Invalid group ID'),
    body('birthdate').isISO8601().withMessage('Invalid birthdate').toDate(),
    handleValidationErrors
  ],

  update: [
    param('id').isInt({ min: 1 }).withMessage('Invalid student ID'),
    body('studentNumber')
      .optional()
      .trim()
      .matches(/^[A-Z0-9]{6,20}$/)
      .withMessage('Student number must be 6-20 uppercase letters/numbers'),
    body('groupId').optional().isInt({ min: 1 }).withMessage('Invalid group ID'),
    body('birthdate').optional().isISO8601().withMessage('Invalid birthdate').toDate(),
    handleValidationErrors
  ],

  delete: [
    param('id').isInt({ min: 1 }).withMessage('Invalid student ID'),
    handleValidationErrors
  ]
};

// Group validators
const groupValidators = {
  create: [
    body('name').trim().notEmpty().withMessage('Group name is required'),
    body('year')
      .isInt({ min: 2000, max: 2100 })
      .withMessage('Year must be between 2000 and 2100'),
    handleValidationErrors
  ],

  update: [
    param('id').isInt({ min: 1 }).withMessage('Invalid group ID'),
    body('name').optional().trim().notEmpty().withMessage('Group name cannot be empty'),
    body('year')
      .optional()
      .isInt({ min: 2000, max: 2100 })
      .withMessage('Year must be between 2000 and 2100'),
    handleValidationErrors
  ]
};

// Subject validators
const subjectValidators = {
  create: [
    body('name').trim().notEmpty().withMessage('Subject name is required'),
    body('code')
      .trim()
      .matches(/^[A-ZА-ЯЁ]{2,4}[0-9]{3,4}$/)
      .withMessage('Code must be 2-4 uppercase letters (Latin or Cyrillic) followed by 3-4 digits'),
    body('teacherUserId').optional().isInt({ min: 1 }).withMessage('Invalid teacher ID'),
    body('description').optional().trim(),
    handleValidationErrors
  ],

  update: [
    param('id').isInt({ min: 1 }).withMessage('Invalid subject ID'),
    body('name').optional().trim().notEmpty().withMessage('Subject name cannot be empty'),
    body('code')
      .optional()
      .trim()
      .matches(/^[A-ZА-ЯЁ]{2,4}[0-9]{3,4}$/)
      .withMessage('Code must be 2-4 uppercase letters (Latin or Cyrillic) followed by 3-4 digits'),
    body('teacherUserId').optional().isInt({ min: 1 }).withMessage('Invalid teacher ID'),
    body('description').optional().trim(),
    handleValidationErrors
  ]
};

// Grade validators
const gradeValidators = {
  create: [
    body('studentId').isInt({ min: 1 }).withMessage('Invalid student ID'),
    body('subjectId').isInt({ min: 1 }).withMessage('Invalid subject ID'),
    body('grade')
      .isFloat({ min: 0, max: 100 })
      .withMessage('Grade must be between 0 and 100'),
    body('type')
      .isIn(['exam', 'midterm', 'quiz', 'homework', 'project', 'attendance'])
      .withMessage('Invalid grade type'),
    body('date').optional().isISO8601().withMessage('Invalid date').toDate(),
    body('comment').optional().trim(),
    handleValidationErrors
  ],

  update: [
    param('id').isInt({ min: 1 }).withMessage('Invalid grade ID'),
    body('grade')
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage('Grade must be between 0 and 100'),
    body('type')
      .optional()
      .isIn(['exam', 'midterm', 'quiz', 'homework', 'project', 'attendance'])
      .withMessage('Invalid grade type'),
    body('date').optional().isISO8601().withMessage('Invalid date').toDate(),
    body('comment').optional().trim(),
    handleValidationErrors
  ]
};

// Backup validators
const backupValidators = {
  create: [
    body('type')
      .isIn(['logical_dump', 'physical_basebackup', 'wal_archive', 'incremental'])
      .withMessage('Invalid backup type'),
    body('encrypted').optional().isBoolean().withMessage('Encrypted must be boolean'),
    handleValidationErrors
  ],

  restore: [
    body('backupId').isInt({ min: 1 }).withMessage('Invalid backup ID'),
    body('targetTime').optional().isISO8601().withMessage('Invalid target time'),
    body('isDryRun').optional().isBoolean().withMessage('isDryRun must be boolean'),
    handleValidationErrors
  ]
};

// Query parameter validators
const queryValidators = {
  pagination: [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1').toInt(),
    query('limit').optional().isInt({ min: 1, max: 10000 }).withMessage('Limit must be 1-10000').toInt(),
    handleValidationErrors
  ],

  search: [
    query('search').optional().trim(),
    query('sortBy').optional().trim(),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc'),
    handleValidationErrors
  ]
};

module.exports = {
  handleValidationErrors,
  userValidators,
  studentValidators,
  groupValidators,
  subjectValidators,
  gradeValidators,
  backupValidators,
  queryValidators
};

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');

const config = require('./config/config');
const logger = require('./utils/logger');
const { testConnection, closePool } = require('./config/database');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const backupService = require('./services/backupService');

// Import routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const studentRoutes = require('./routes/studentRoutes');
const groupRoutes = require('./routes/groupRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const gradeRoutes = require('./routes/gradeRoutes');
const backupRoutes = require('./routes/backupRoutes');
const restoreRoutes = require('./routes/restoreRoutes'); // Only logical restore enabled
const captchaRoutes = require('./routes/captchaRoutes');
// REMOVED: teacherAssignmentRoutes and groupSubjectRoutes (DB optimization)
// Teachers are now assigned directly in subjects table
// Subjects are filtered by course/semester instead of M:N group_subjects

// Create Express app
const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false // Adjust for your needs
}));

// CORS
app.use(cors({
  origin: config.security.corsOrigin,
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compression
app.use(compression());

// Logging
app.use(morgan('combined', { stream: logger.stream }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: config.nodeEnv
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/restore', restoreRoutes); // Only logical restore enabled
app.use('/api/captcha', captchaRoutes);
// REMOVED: /api/teacher-assignments and /api/group-subjects (DB optimization)

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'University Data API',
    version: '1.0.0',
    documentation: '/api/docs',
    health: '/health'
  });
});

// 404 handler
app.use(notFound);

// Error handler
app.use(errorHandler);

// Scheduled backup job
if (config.backup.scheduleCron) {
  cron.schedule(config.backup.scheduleCron, async () => {
    logger.info('Starting scheduled backup...');
    try {
      // Get system admin user for scheduled backups
      const result = await require('./config/database').query(
        'SELECT id FROM users WHERE role = \'sysadmin\' LIMIT 1'
      );

      if (result.rows.length > 0) {
        const userId = result.rows[0].id;
        await backupService.createLogicalDump(userId, { compress: true, encrypt: false });
        logger.info('Scheduled backup completed successfully');
      } else {
        logger.error('No sysadmin user found for scheduled backup');
      }
    } catch (error) {
      logger.error('Scheduled backup failed:', error);
    }
  });

  logger.info(`Scheduled backup configured: ${config.backup.scheduleCron}`);
}

// Scheduled cleanup job (daily at 3 AM)
cron.schedule('0 3 * * *', async () => {
  logger.info('Starting scheduled backup cleanup...');
  try {
    const deletedCount = await backupService.cleanupOldBackups();
    logger.info(`Scheduled cleanup completed: ${deletedCount} old backups removed`);
  } catch (error) {
    logger.error('Scheduled cleanup failed:', error);
  }
});

// Start server
const PORT = config.port;

const startServer = async () => {
  try {
    // Test database connection
    const dbConnected = await testConnection();

    if (!dbConnected) {
      logger.error('Failed to connect to database. Exiting...');
      process.exit(1);
    }

    // Start listening
    const server = app.listen(PORT, () => {
      logger.info(`Server running in ${config.nodeEnv} mode on port ${PORT}`);
      logger.info(`API available at http://localhost:${PORT}/api`);
      logger.info(`Health check at http://localhost:${PORT}/health`);
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      logger.info(`${signal} received. Starting graceful shutdown...`);

      server.close(async () => {
        logger.info('HTTP server closed');

        try {
          await closePool();
          logger.info('Database connections closed');
          process.exit(0);
        } catch (error) {
          logger.error('Error during shutdown:', error);
          process.exit(1);
        }
      });

      // Force shutdown after 30 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 30000);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      gracefulShutdown('UNCAUGHT_EXCEPTION');
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server only if this file is run directly
if (require.main === module) {
  startServer();
}

module.exports = app;

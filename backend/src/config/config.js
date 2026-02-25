require('dotenv').config();

const config = {
  // Server configuration
  port: parseInt(process.env.PORT || '3001'),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Database configuration
  database: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432'),
    database: process.env.POSTGRES_DB || 'university_db',
    user: process.env.POSTGRES_USER || 'university_admin',
    password: process.env.POSTGRES_PASSWORD
  },
  
  // Backup user configuration
  backupUser: {
    user: process.env.BACKUP_USER || 'backup_user',
    password: process.env.BACKUP_PASSWORD
  },
  
  // JWT configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'change_this_secret_key',
    expire: process.env.JWT_EXPIRE || '24h',
    refreshExpire: process.env.JWT_REFRESH_EXPIRE || '7d'
  },
  
  // Security configuration
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || '12'),
    sessionSecret: process.env.SESSION_SECRET || 'change_this_session_secret',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000'
  },
  
  // Backup configuration
  backup: {
    path: process.env.BACKUP_PATH || './backups',
    walArchivePath: process.env.WAL_ARCHIVE_PATH || './wal_archive',
    retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'),
    scheduleCron: process.env.BACKUP_SCHEDULE_CRON || '0 2 * * *',
    encryptionKey: process.env.BACKUP_ENCRYPTION_KEY,
    gpgRecipient: process.env.GPG_RECIPIENT
  },
  
  // S3 configuration (optional)
  s3: {
    enabled: process.env.S3_ENABLED === 'true',
    endpoint: process.env.S3_ENDPOINT,
    bucket: process.env.S3_BUCKET,
    accessKey: process.env.S3_ACCESS_KEY,
    secretKey: process.env.S3_SECRET_KEY,
    region: process.env.S3_REGION || 'us-east-1'
  },
  
  // Notification configuration
  notifications: {
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      chatId: process.env.TELEGRAM_CHAT_ID
    },
    email: {
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT || '587'),
      user: process.env.EMAIL_USER,
      password: process.env.EMAIL_PASSWORD,
      from: process.env.EMAIL_FROM || 'backup@university.edu',
      to: process.env.EMAIL_TO || 'admin@university.edu'
    }
  },
  
  // Monitoring configuration
  monitoring: {
    enabled: process.env.ENABLE_METRICS === 'true',
    port: parseInt(process.env.METRICS_PORT || '9090')
  },
  
  // Rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 1000 // Increased for development
  }
};

// Validation
const requiredEnvVars = ['JWT_SECRET', 'POSTGRES_PASSWORD'];
const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingEnvVars.length > 0 && config.nodeEnv === 'production') {
  console.error('Missing required environment variables:', missingEnvVars.join(', '));
  process.exit(1);
}

module.exports = config;

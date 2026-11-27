/**
 * Backend Server Entry Point
 * 
 * Listens on configured PORT and manages graceful process termination.
 */

const app = require('./app');
const { env } = require('./config/env');
const { logger } = require('./utils/logger');

const server = app.listen(env.PORT, () => {
  logger.info(`Audit Logging Backend API listening on port ${env.PORT} in ${env.NODE_ENV} mode`, {
    port: env.PORT,
    environment: env.NODE_ENV,
    corsOrigin: env.CORS_ORIGIN,
    apiPrefix: '/api/v1'
  });
});

// Graceful Shutdown Handler
function handleGracefulShutdown(signal) {
  logger.info(`Received ${signal}. Gracefully shutting down HTTP server...`);
  server.close(() => {
    logger.info('HTTP server closed. Exiting process.');
    process.exit(0);
  });

  // Force close if connections don't drain within 10 seconds
  setTimeout(() => {
    logger.error('Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection at:', { promise, reason: reason instanceof Error ? reason.stack : reason });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception thrown:', { error: error.stack });
  process.exit(1);
});

module.exports = server;

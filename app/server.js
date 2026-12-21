'use strict';

const { app } = require('./index');
const logger = require('./logger');

const PORT = Number.parseInt(process.env.PORT || '8000', 10);
const HOST = process.env.HOST || '0.0.0.0';

const server = app.listen(PORT, HOST, () => {
  logger.info('Server started', {
    host: HOST,
    port: PORT,
    node_version: process.version,
  });
});

function shutdown(signal) {
  logger.info('Shutdown signal received', { signal });
  server.close(async () => {
    await logger.closeLogger();
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout', { signal });
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

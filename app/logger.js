'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LEVELS = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
};

const SERVICE_NAME = process.env.SERVICE_NAME || 'esof401-js-api';
const STUDENT_ID = process.env.STUDENT_ID || '20222022814';
const MIN_LEVEL = LEVELS[(process.env.LOG_LEVEL || 'INFO').toUpperCase()] ?? LEVELS.INFO;
const LOG_FILE = process.env.LOG_FILE || '';

let fileStream = null;
if (LOG_FILE) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fileStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });
    fileStream.on('error', (err) => {
      process.stderr.write(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'ERROR',
          service: SERVICE_NAME,
          student_id: STUDENT_ID,
          message: `Failed to write to LOG_FILE: ${err.message}`,
        }) + '\n'
      );
    });
  } catch (err) {
    process.stderr.write(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'ERROR',
        service: SERVICE_NAME,
        student_id: STUDENT_ID,
        message: `Failed to initialize LOG_FILE: ${err.message}`,
      }) + '\n'
    );
  }
}

function log(level, message, extra = {}) {
  const normalizedLevel = level.toUpperCase();
  const numericLevel = LEVELS[normalizedLevel] ?? LEVELS.INFO;
  if (numericLevel < MIN_LEVEL) {
    return null;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level: normalizedLevel,
    service: SERVICE_NAME,
    student_id: STUDENT_ID,
    message,
    ...extra,
  };

  const line = JSON.stringify(entry) + '\n';
  if (normalizedLevel === 'ERROR') {
    process.stderr.write(line);
  } else {
    process.stdout.write(line);
  }

  if (fileStream && !fileStream.destroyed) {
    fileStream.write(line);
  }

  return entry;
}

function closeLogger() {
  return new Promise((resolve) => {
    if (!fileStream || fileStream.destroyed) {
      resolve();
      return;
    }
    fileStream.end(() => resolve());
  });
}

module.exports = {
  SERVICE_NAME,
  STUDENT_ID,
  log,
  debug: (message, extra) => log('DEBUG', message, extra),
  info: (message, extra) => log('INFO', message, extra),
  warn: (message, extra) => log('WARN', message, extra),
  error: (message, extra) => log('ERROR', message, extra),
  closeLogger,
};

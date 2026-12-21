'use strict';

const express = require('express');
const logger = require('./logger');
const {
  register,
  httpRequestsTotal,
  httpRequestDurationSeconds,
} = require('./metrics');

function createInitialItems() {
  return [
    { id: 1, name: 'Docker Engine', category: 'containerization' },
    { id: 2, name: 'GitHub Actions', category: 'ci-cd' },
    { id: 3, name: 'Prometheus & Grafana', category: 'monitoring' },
    { id: 4, name: 'Loki & Promtail', category: 'logging' },
  ];
}

function normalizeEndpoint(req) {
  if (req.route && req.route.path) {
    return `${req.baseUrl || ''}${req.route.path}`;
  }
  return req.path || 'unknown';
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  const items = createInitialItems();
  let nextId = items.length + 1;

  // Request timing, Prometheus instrumentation, and structured JSON logging middleware
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();

    res.on('finish', () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      const durationMs = Number((durationSeconds * 1000).toFixed(2));
      const endpoint = normalizeEndpoint(req);
      const status = String(res.statusCode);
      const labels = {
        method: req.method,
        endpoint,
        status,
      };

      httpRequestsTotal.inc(labels);
      httpRequestDurationSeconds.observe(labels, durationSeconds);

      // Avoid flooding INFO logs with Prometheus scrape requests
      if (endpoint === '/metrics' && res.statusCode < 400) {
        logger.debug('Metrics scraped', {
          method: req.method,
          endpoint,
          status: res.statusCode,
          latency_ms: durationMs,
        });
        return;
      }

      const logMeta = {
        method: req.method,
        endpoint,
        status: res.statusCode,
        latency_ms: durationMs,
      };

      if (res.statusCode >= 500) {
        logger.error(res.locals.errorMessage || 'HTTP request failed', {
          ...logMeta,
          ...(res.locals.errorName ? { error_name: res.locals.errorName } : {}),
        });
      } else if (res.statusCode >= 400) {
        logger.warn('HTTP client error', logMeta);
      } else {
        logger.info('HTTP request completed', logMeta);
      }
    });

    next();
  });

  app.get('/', (req, res) => {
    res.json({
      service: logger.SERVICE_NAME,
      student_id: logger.STUDENT_ID,
      message: 'ESOF401 JavaScript Deployment & Observability API',
      endpoints: ['/health', '/items', '/items/:id', '/error', '/metrics'],
    });
  });

  app.get('/health', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: logger.SERVICE_NAME,
      student_id: logger.STUDENT_ID,
      uptime_seconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/items', (req, res) => {
    res.status(200).json({
      count: items.length,
      student_id: logger.STUDENT_ID,
      items,
    });
  });

  app.get('/items/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const item = items.find((entry) => entry.id === id);

    if (!item) {
      return res.status(404).json({
        error: 'Item not found',
        id: req.params.id,
      });
    }

    return res.status(200).json(item);
  });

  app.post('/items', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : 'general';

    if (!name) {
      return res.status(400).json({
        error: 'Field "name" is required and must be a non-empty string',
      });
    }

    const newItem = { id: nextId++, name, category };
    items.push(newItem);
    return res.status(201).json(newItem);
  });

  app.get('/error', (req, res, next) => {
    const err = new Error('Simulated server error for observability verification');
    err.statusCode = 500;
    next(err);
  });

  app.get('/metrics', async (req, res, next) => {
    try {
      res.set('Content-Type', register.contentType);
      res.end(await register.metrics());
    } catch (err) {
      next(err);
    }
  });

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({
      error: 'Not found',
      path: req.path,
    });
  });

  // Central error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    res.locals.errorMessage = err.message || 'Unhandled application error';
    res.locals.errorName = err.name || 'Error';

    res.status(statusCode).json({
      error: statusCode >= 500 ? 'Internal Server Error' : err.message,
      detail: err.message,
      student_id: logger.STUDENT_ID,
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}

const app = createApp();

module.exports = { app, createApp };

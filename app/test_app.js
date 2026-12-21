'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('./index');

test('GET / returns service metadata and student_id', async () => {
  const app = createApp();
  const res = await request(app).get('/');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.service, process.env.SERVICE_NAME || 'esof401-js-api');
  assert.ok(Array.isArray(res.body.endpoints));
  assert.ok(res.body.student_id);
});

test('GET /health returns status ok', async () => {
  const app = createApp();
  const res = await request(app).get('/health');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(typeof res.body.uptime_seconds, 'number');
  assert.ok(res.body.timestamp);
});

test('GET /items returns initial item list', async () => {
  const app = createApp();
  const res = await request(app).get('/items');
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.count >= 4);
  assert.ok(Array.isArray(res.body.items));
  assert.equal(res.body.items[0].name, 'Docker Engine');
});

test('GET /items/:id returns single item and 404 for unknown id', async () => {
  const app = createApp();
  const okRes = await request(app).get('/items/1');
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.id, 1);

  const notFoundRes = await request(app).get('/items/999');
  assert.equal(notFoundRes.statusCode, 404);
});

test('POST /items creates a new item and validates input', async () => {
  const app = createApp();
  const badRes = await request(app).post('/items').send({});
  assert.equal(badRes.statusCode, 400);

  const createRes = await request(app)
    .post('/items')
    .send({ name: 'Alertmanager', category: 'alerting' });
  assert.equal(createRes.statusCode, 201);
  assert.equal(createRes.body.name, 'Alertmanager');
  assert.equal(createRes.body.category, 'alerting');

  const listRes = await request(app).get('/items');
  assert.ok(listRes.body.items.some((item) => item.name === 'Alertmanager'));
});

test('GET /error returns HTTP 500 JSON response', async () => {
  const app = createApp();
  const res = await request(app).get('/error');
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.error, 'Internal Server Error');
  assert.ok(res.body.detail.includes('Simulated server error'));
});

test('GET /metrics exposes Prometheus metrics for requests and latency', async () => {
  const app = createApp();
  await request(app).get('/health');
  await request(app).get('/error');

  const res = await request(app).get('/metrics');
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-type'], /text\/plain/);
  assert.match(res.text, /http_requests_total/);
  assert.match(res.text, /http_request_duration_seconds/);
  assert.match(res.text, /endpoint="\/health"/);
  assert.match(res.text, /status="500"/);
});

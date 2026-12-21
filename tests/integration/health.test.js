import request from 'supertest';
import { createApp } from '../../src/app.js';

const app = createApp();

describe('Phase 2 Health & API v1 Bootstrap', () => {
  it('GET /health returns ok with INR currency and SMS disabled', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.currency).toBe('INR');
    expect(res.body.data.smsEnabled).toBe(false);
  });

  it('GET /api/v1 lists all 16 API modules', async () => {
    const res = await request(app).get('/api/v1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.modules).toHaveLength(16);
  });

  it('returns structured 404 for unknown route', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });
});

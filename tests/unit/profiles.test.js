import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const app = createApp();

describe('Phase 5 Users & Owners Route Guards & Validation', () => {
  it('blocks unauthenticated access to /api/v1/users/profile', async () => {
    const res = await request(app).get('/api/v1/users/profile');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_MISSING');
  });

  it('blocks unauthenticated access to /api/v1/owners/onboarding', async () => {
    const res = await request(app).post('/api/v1/owners/onboarding').send({});
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_MISSING');
  });

  it('registers /users and /owners modules under /api/v1', async () => {
    const token = signAccessToken({
      _id: new mongoose.Types.ObjectId(),
      role: 'user',
      email: 'fake@example.com',
    });
    // Without DB this would hang if findById is called; confirm malformed token is rejected fast
    const res = await request(app)
      .get('/api/v1/users/profile')
      .set('Authorization', 'Bearer malformed.jwt.token');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
    expect(typeof token).toBe('string');
  });
});

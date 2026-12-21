import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import {
  generateRandomToken,
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/utils/jwt.js';

const app = createApp();

describe('Phase 4 JWT & Auth Route Security', () => {
  it('signs and verifies access tokens with role and issuer', () => {
    const user = {
      _id: new mongoose.Types.ObjectId(),
      role: 'owner',
      email: 'owner@example.com',
    };
    const token = signAccessToken(user);
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe(user._id.toString());
    expect(decoded.role).toBe('owner');
    expect(decoded.type).toBe('access');
  });

  it('signs and verifies refresh tokens with familyId and jti', () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signRefreshToken({ userId, familyId: 'fam-123' });
    const decoded = verifyRefreshToken(token);
    expect(decoded.sub).toBe(userId.toString());
    expect(decoded.fid).toBe('fam-123');
    expect(decoded.type).toBe('refresh');
    expect(decoded.jti).toBeDefined();
  });

  it('hashes tokens deterministically and parses duration strings', () => {
    const raw = generateRandomToken(16);
    expect(hashToken(raw)).toBe(hashToken(raw));
    expect(hashToken(raw)).not.toBe(raw);
    expect(parseDurationMs('15m')).toBe(15 * 60 * 1000);
    expect(parseDurationMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('rejects missing bearer token on GET /api/v1/auth/me', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_MISSING');
  });

  it('validates owner registration requires businessName', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Test',
      email: 'owner@test.com',
      password: 'Password123',
      role: 'owner',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors.some((e) => e.field === 'body.businessName')).toBe(true);
  });

  it('rejects weak password on registration', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Weak Pass',
      email: 'weak@test.com',
      password: 'simple',
      role: 'user',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects admin role self-registration via Zod enum', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Sneaky User',
      email: 'admin-try@test.com',
      password: 'Password123',
      role: 'admin',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects refresh call when cookie is missing', async () => {
    const res = await request(app).post('/api/v1/auth/refresh');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('REFRESH_MISSING');
  });
});

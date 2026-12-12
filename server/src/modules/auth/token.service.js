import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getEnv } from '../../config/env.js';
import { AuthError } from '../../utils/errors.js';

export const tokenService = {
  signAccessToken({ userId, role }) {
    const env = getEnv();
    return jwt.sign(
      {
        sub: String(userId),
        role,
      },
      env.JWT_ACCESS_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: env.JWT_ACCESS_TTL,
      }
    );
  },

  verifyAccessToken(token) {
    const env = getEnv();
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
        clockTolerance: 5,
      });

      if (!payload || typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
        throw new AuthError('Invalid access token claims');
      }

      return {
        userId: payload.sub,
        role: payload.role,
        exp: payload.exp,
        iat: payload.iat,
      };
    } catch (err) {
      if (err instanceof AuthError) throw err;
      throw new AuthError('Invalid or expired access token');
    }
  },

  generateRefreshToken() {
    return crypto.randomBytes(32).toString('base64url');
  },

  hashRefreshToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  },

  generateTokenFamily() {
    return crypto.randomUUID();
  },
};

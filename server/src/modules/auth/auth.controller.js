import { getEnv } from '../../config/env.js';
import { ForbiddenError } from '../../utils/errors.js';

export const REFRESH_COOKIE_NAME = 'kittrack_rt';

function getRefreshCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function getClearCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: '/api/v1/auth',
  };
}

function assertAllowedOrigin(req) {
  const env = getEnv();
  const origin = req.get('origin');
  if (origin) {
    if (!env.ALLOWED_ORIGINS.includes(origin)) {
      throw new ForbiddenError('Origin not permitted for cookie endpoint');
    }
    return;
  }

  if (env.NODE_ENV === 'production') {
    const referer = req.get('referer');
    const refererAllowed =
      referer && env.ALLOWED_ORIGINS.some((allowed) => referer.startsWith(allowed));
    if (!refererAllowed) {
      throw new ForbiddenError('Missing Origin header on cookie endpoint');
    }
  }
}

export function createAuthController(authService) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register(req.validated.body, {
          userAgent: req.get('user-agent'),
          ip: req.ip,
        });

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
        res.status(201).json({
          accessToken: result.accessToken,
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login(req.validated.body, {
          userAgent: req.get('user-agent'),
          ip: req.ip,
        });

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
        res.status(200).json({
          accessToken: result.accessToken,
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        assertAllowedOrigin(req);
        const token = req.cookies?.[REFRESH_COOKIE_NAME];
        const result = await authService.refresh(token, {
          userAgent: req.get('user-agent'),
          ip: req.ip,
        });

        if (result.rotated && result.refreshToken) {
          res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
        }

        res.status(200).json({
          accessToken: result.accessToken,
          user: result.user,
        });
      } catch (err) {
        if (err?.status === 401) {
          res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        }
        next(err);
      }
    },

    async logout(req, res, next) {
      try {
        assertAllowedOrigin(req);
        const token = req.cookies?.[REFRESH_COOKIE_NAME];
        await authService.logout(token);
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        res.status(200).json({ message: 'Logged out successfully' });
      } catch (err) {
        next(err);
      }
    },

    async logoutAll(req, res, next) {
      try {
        assertAllowedOrigin(req);
        await authService.logoutAll(req.user.id);
        res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
        res.status(200).json({ message: 'All sessions revoked' });
      } catch (err) {
        next(err);
      }
    },
  };
}

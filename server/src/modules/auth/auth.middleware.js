import { AuthError, ForbiddenError } from '../../utils/errors.js';
import { tokenService } from './token.service.js';

export function createAuthMiddleware({
  userService,
  isUserDenylisted = async () => false,
} = {}) {
  async function authenticate(req, _res, next) {
    try {
      const authHeader = req.get('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new AuthError('Missing or invalid Authorization header');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw new AuthError('Missing bearer token');
      }

      const claims = tokenService.verifyAccessToken(token);

      // Fail-open Redis denylist check
      let denylisted = false;
      try {
        denylisted = await isUserDenylisted(claims.userId);
      } catch {
        denylisted = false;
      }

      if (denylisted) {
        throw new AuthError('Session has been revoked');
      }

      // Verify user existence and active status against authoritative store
      const user = await userService.findById(claims.userId);
      if (!user || !user.isActive) {
        throw new AuthError('User account is inactive or no longer exists');
      }

      req.user = {
        id: String(user._id),
        role: user.role,
        email: user.email,
        name: user.name,
      };
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireRole(...allowedRoles) {
    return (req, _res, next) => {
      if (!req.user) {
        return next(new AuthError('Authentication required'));
      }
      if (!allowedRoles.includes(req.user.role)) {
        return next(new ForbiddenError('Insufficient permissions'));
      }
      return next();
    };
  }

  return { authenticate, requireRole };
}

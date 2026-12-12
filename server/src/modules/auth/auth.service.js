import { getEnv } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AuthError } from '../../utils/errors.js';
import { passwordService } from './password.service.js';
import { tokenService } from './token.service.js';
import { sessionRepository } from './session.repository.js';

export function createAuthService({ userService }) {
  async function issueSessionAndTokens(user, meta = {}, tokenFamily = null) {
    const env = getEnv();
    const refreshToken = tokenService.generateRefreshToken();
    const refreshTokenHash = tokenService.hashRefreshToken(refreshToken);
    const family = tokenFamily || tokenService.generateTokenFamily();
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const session = await sessionRepository.create({
      userId: user._id,
      refreshTokenHash,
      tokenFamily: family,
      userAgent: meta.userAgent || null,
      ip: meta.ip || null,
      expiresAt,
      lastUsedAt: new Date(),
    });

    const accessToken = tokenService.signAccessToken({
      userId: user._id,
      role: user.role,
    });

    return {
      accessToken,
      refreshToken,
      session,
    };
  }

  return {
    async register({ name, email, password }, meta = {}) {
      const passwordHash = await passwordService.hash(password);
      const user = await userService.createMember({ name, email, passwordHash });
      const { accessToken, refreshToken } = await issueSessionAndTokens(user, meta);
      return { accessToken, refreshToken, user };
    },

    async login({ email, password }, meta = {}) {
      const user = await userService.findByEmailForAuth(email);
      const passwordValid = await passwordService.verify(password, user?.passwordHash);

      if (!user || !passwordValid) {
        throw new AuthError('Invalid email or password');
      }

      if (!user.isActive) {
        throw new AuthError('Account is deactivated');
      }

      const safeUser = {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        activeLoanCount: user.activeLoanCount,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };

      const { accessToken, refreshToken } = await issueSessionAndTokens(safeUser, meta);
      return { accessToken, refreshToken, user: safeUser };
    },

    async refresh(rawRefreshToken, meta = {}) {
      if (!rawRefreshToken) {
        throw new AuthError('Refresh token is missing');
      }

      const env = getEnv();
      const now = new Date();
      const tokenHash = tokenService.hashRefreshToken(rawRefreshToken);
      const existing = await sessionRepository.findByTokenHash(tokenHash);

      if (!existing) {
        throw new AuthError('Invalid refresh token');
      }

      if (existing.revokedAt || existing.expiresAt <= now) {
        throw new AuthError('Refresh token expired or revoked');
      }

      // First try atomic normal rotation
      if (!existing.rotatedAt) {
        const rotated = await sessionRepository.markRotated(existing._id, now);
        if (rotated) {
          const user = await userService.findById(existing.userId);
          if (!user || !user.isActive) {
            await sessionRepository.revokeFamily(existing.tokenFamily, now);
            throw new AuthError('Account is deactivated');
          }

          const { accessToken, refreshToken, session: successor } = await issueSessionAndTokens(
            user,
            meta,
            existing.tokenFamily
          );
          await sessionRepository.setReplacedBy(existing._id, successor._id);

          return {
            accessToken,
            refreshToken,
            user,
            rotated: true,
          };
        }
      }

      // Concurrent-tab grace window: re-fetch to inspect rotatedAt
      const current = await sessionRepository.findById(existing._id);
      if (current && !current.revokedAt && current.rotatedAt) {
        const graceCutoff = new Date(now.getTime() - env.REFRESH_GRACE_SECONDS * 1000);
        const claimed = await sessionRepository.claimGraceWindow(current._id, now, graceCutoff);

        if (claimed) {
          const user = await userService.findById(current.userId);
          if (!user || !user.isActive) {
            await sessionRepository.revokeFamily(current.tokenFamily, now);
            throw new AuthError('Account is deactivated');
          }

          const accessToken = tokenService.signAccessToken({
            userId: user._id,
            role: user.role,
          });

          return {
            accessToken,
            refreshToken: null,
            user,
            rotated: false,
          };
        }
      }

      // Reuse detected outside grace window or after grace already consumed
      logger.warn(
        { userId: String(existing.userId), tokenFamily: existing.tokenFamily },
        'SECURITY ALERT: Refresh token reuse detected; revoking entire token family'
      );
      await sessionRepository.revokeFamily(existing.tokenFamily, now);
      throw new AuthError('Refresh token reuse detected');
    },

    async logout(rawRefreshToken) {
      if (!rawRefreshToken) return;
      const tokenHash = tokenService.hashRefreshToken(rawRefreshToken);
      const session = await sessionRepository.findByTokenHash(tokenHash);
      if (session) {
        await sessionRepository.revokeById(session._id);
      }
    },

    async logoutAll(userId) {
      await sessionRepository.revokeAllForUser(userId);
    },
  };
}

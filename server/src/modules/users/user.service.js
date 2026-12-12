import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { userRepository } from './user.repository.js';

/**
 * Creates the users service with optional callbacks for session revocation / denylisting
 * so the users module stays decoupled from auth and Redis.
 */
export function createUserService({ onAccessRevoked = async () => {} } = {}) {
  return {
    async createMember({ name, email, passwordHash }, session = null) {
      try {
        return await userRepository.create(
          {
            name,
            email,
            passwordHash,
            role: 'member',
            isActive: true,
            activeLoanCount: 0,
          },
          session
        );
      } catch (err) {
        if (err?.code === 11000) {
          throw new ConflictError('An account with this email already exists');
        }
        throw err;
      }
    },

    async findByEmailForAuth(email) {
      return userRepository.findByEmail(email, { includePassword: true });
    },

    async findById(id, options = {}) {
      return userRepository.findById(id, options);
    },

    async getProfile(userId) {
      const user = await userRepository.findById(userId);
      if (!user) {
        throw new NotFoundError('User not found');
      }
      return user;
    },

    async listUsers(query) {
      return userRepository.list(query);
    },

    async updateStatus(targetUserId, isActive, actorId) {
      if (String(targetUserId) === String(actorId) && !isActive) {
        throw new ConflictError('Admins cannot deactivate their own account');
      }
      const updated = await userRepository.updateStatus(targetUserId, isActive);
      if (!updated) {
        throw new NotFoundError('User not found');
      }
      if (!isActive) {
        await onAccessRevoked(String(targetUserId), { reason: 'deactivated' });
      }
      return updated;
    },

    async updateRole(targetUserId, role, actorId) {
      if (String(targetUserId) === String(actorId) && role !== 'admin') {
        throw new ConflictError('Admins cannot demote their own account');
      }
      const existing = await userRepository.findById(targetUserId);
      if (!existing) {
        throw new NotFoundError('User not found');
      }
      const updated = await userRepository.updateRole(targetUserId, role);
      if (existing.role === 'admin' && role === 'member') {
        await onAccessRevoked(String(targetUserId), { reason: 'demoted' });
      }
      return updated;
    },

    async reserveLoanSlot(userId, maxActiveLoans, session) {
      return userRepository.incrementActiveLoanCount(userId, maxActiveLoans, session);
    },

    async releaseLoanSlot(userId, session) {
      return userRepository.decrementActiveLoanCount(userId, session);
    },
  };
}

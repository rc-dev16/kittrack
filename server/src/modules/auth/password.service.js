import bcrypt from 'bcrypt';
import { ValidationError } from '../../utils/errors.js';

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_UTF8_BYTES = 72;

// Precomputed bcrypt hash used when email is not found to equalize login response timing.
let dummyHashPromise = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('kittrack-constant-time-dummy-password', BCRYPT_COST);
  }
  return dummyHashPromise;
}

export const passwordService = {
  validatePolicy(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw new ValidationError('Password must be at least 8 characters long');
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_UTF8_BYTES) {
      throw new ValidationError('Password must not exceed 72 UTF-8 bytes');
    }
  },

  async hash(password) {
    this.validatePolicy(password);
    return bcrypt.hash(password, BCRYPT_COST);
  },

  async verify(password, hash) {
    if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_UTF8_BYTES) {
      await bcrypt.compare('invalid-length', await getDummyHash());
      return false;
    }
    if (!hash) {
      await bcrypt.compare(password, await getDummyHash());
      return false;
    }
    return bcrypt.compare(password, hash);
  },
};

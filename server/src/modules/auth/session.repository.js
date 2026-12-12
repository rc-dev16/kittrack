import { Session } from './session.model.js';

export const sessionRepository = {
  async create(data) {
    const doc = await Session.create(data);
    return doc.toObject();
  },

  async findByTokenHash(refreshTokenHash) {
    return Session.findOne({ refreshTokenHash }).lean();
  },

  async findById(id) {
    return Session.findById(id).lean();
  },

  async markRotated(sessionId, now) {
    return Session.findOneAndUpdate(
      {
        _id: sessionId,
        rotatedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: { rotatedAt: now, lastUsedAt: now },
      },
      { returnDocument: 'after' }
    ).lean();
  },

  async setReplacedBy(sessionId, successorId) {
    await Session.updateOne({ _id: sessionId }, { $set: { replacedBy: successorId } });
  },

  async claimGraceWindow(sessionId, now, graceCutoff) {
    return Session.findOneAndUpdate(
      {
        _id: sessionId,
        revokedAt: null,
        graceUsedAt: null,
        rotatedAt: { $gte: graceCutoff },
        expiresAt: { $gt: now },
      },
      {
        $set: { graceUsedAt: now, lastUsedAt: now },
      },
      { returnDocument: 'after' }
    ).lean();
  },

  async revokeById(sessionId, now = new Date()) {
    await Session.updateOne(
      { _id: sessionId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  },

  async revokeFamily(tokenFamily, now = new Date()) {
    await Session.updateMany(
      { tokenFamily, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  },

  async revokeAllForUser(userId, now = new Date()) {
    await Session.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  },
};

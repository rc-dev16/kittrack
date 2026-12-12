# ADR 004: Opaque Rotating Refresh Tokens with 20s Grace Window

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Long-lived JWTs cannot be revoked. Strict single-use rotation without a grace window logs users out when two browser tabs refresh simultaneously.

## Decision
Issue 10-minute `HS256` JWT access tokens in memory and 32-byte opaque rotating refresh tokens (SHA-256 hashed in MongoDB) grouped by `tokenFamily`. Allow a one-time 20-second grace window on a recently rotated token returning an access token without re-rotating; treat reuse outside the grace window as theft and revoke the entire family.

## Consequences
- Compromised refresh tokens are detected and family-revoked without false logouts during concurrent tab refreshes.

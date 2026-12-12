# 05 - Authentication & Security Design

- **Title:** KitTrack Custom Authentication Design
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Token Lifecycle

```mermaid
sequenceDiagram
    participant B as Browser (Memory)
    participant API as Express Auth
    participant DB as MongoDB (Sessions)
    participant R as Redis (Denylist)

    B->>API: POST /api/v1/auth/login
    API->>DB: Create Session (sha256(refresh), familyId)
    API-->>B: 200 { accessToken (10m HS256), user } + Set-Cookie (HttpOnly, SameSite=Strict)

    Note over B,API: Concurrent Tab Refresh within 20s Grace Window
    B->>API: Tab 1: POST /api/v1/auth/refresh (Token T1)
    API->>DB: Mark T1 rotatedAt=now, create T2 (same familyId)
    API-->>B: 200 { accessToken } + Set-Cookie (T2)
    B->>API: Tab 2: POST /api/v1/auth/refresh (Token T1 within 20s)
    API->>DB: Atomic claim graceUsedAt=now on T1
    API-->>B: 200 { accessToken } (no Set-Cookie overwrite)

    Note over B,API: Token Reuse Outside Grace Window
    B->>API: Replay T1 after 20s (or 2nd grace call)
    API->>DB: Revoke entire tokenFamily (revokedAt=now)
    API-->>B: 401 Unauthorized + Clear Cookie
```

## Security Controls

1. **Access Token**: 10-minute JWT signed with pinned `HS256` (`algorithms: ['HS256']` on verify), claims `{ sub, role, iat, exp }`. Stored strictly in React state/memory—never `localStorage`.
2. **Refresh Token**: 32-byte CSPRNG opaque token, stored as SHA-256 hex digest in `sessions`, transmitted via `HttpOnly; SameSite=Strict` cookie (`Secure` in production) scoped to `/api/v1/auth`.
3. **Single-Origin & CSRF**: Deployed behind `nginx` on one origin so `SameSite=Strict` works reliably across browsers. Cookie endpoints (`/refresh`, `/logout`, `/logout-all`) verify `Origin` against `ALLOWED_ORIGINS`.
4. **Password Hashing**: `bcrypt` cost 12, minimum 8 characters, maximum 72 UTF-8 bytes (`Buffer.byteLength(pw, 'utf8') <= 72`) to prevent silent truncation.
5. **Deactivation Denylist**: Deactivating a user revokes all MongoDB sessions and sets `kittrack:v1:denylist:user:<id>` in Redis for the 10m access-token TTL. Fails open if Redis is unreachable.

## Open Questions

None.

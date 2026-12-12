# 10 - Security Architecture & OWASP Checklist

- **Title:** KitTrack Security Architecture
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Trust Boundaries

- **Untrusted:** Browser clients and public internet traffic.
- **Trusted:** `nginx` reverse proxy and stateless Express API instances.
- **Private Internal Network Only:** MongoDB replica set (`rs0`) and Redis (zero public ports published in Docker Compose).

## Controls Against OWASP API Security Top 10

| Threat | Control |
| --- | --- |
| Broken Object Level Authorization | Ownership check inside `loan.service.js` transaction (`actor.role === 'admin' \|\| loan.userId === actor.id`) |
| Broken Authentication | Pinned `HS256` 10m JWT in React memory; SHA-256 hashed rotating refresh cookies (`HttpOnly; SameSite=Strict`); reuse family revocation; `bcrypt` cost 12 (`<= 72` UTF-8 bytes) |
| Broken Object Property Level Authorization | Explicit field allowlists + strict Zod `.strict()` schemas rejecting unknown fields (including `role` at registration) |
| Unrestricted Resource Consumption | Redis-backed login (`email + IP`) & API rate limiters with `Retry-After`; `100kb` JSON body limit; cursor/page pagination limits |
| Broken Function Level Authorization | `requireRole('admin')` middleware enforced on all admin routes |
| Security Misconfiguration | `helmet`, CORS origin allowlist, `Origin` verification on cookie endpoints, Twelve-Factor env validation failing closed on missing secrets, `npm audit` in CI |
| Injection (NoSQL) | Strict primitive Zod types + `rejectOperatorKeys` middleware rejecting `$`-prefixed and dotted keys |

## Accepted v1 Trade-Offs

- **Fail-open Redis denylist:** If Redis is unreachable, deactivated users retain access until their 10-minute JWT expires (all refresh tokens are already revoked in MongoDB).

## Open Questions

None.

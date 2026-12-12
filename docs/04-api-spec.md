# 04 - API Specification

- **Title:** KitTrack REST API Contract
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

All endpoints are served under `/api/v1` as JSON, except `/health` and `/ready` at root.

## Error Format (RFC 9457 Problem Details)

```json
{
  "type": "https://kittrack.local/problems/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "Insufficient available stock",
  "errors": [],
  "requestId": "9a7d2c1b-..."
}
```

## Endpoints Overview

### Health
- `GET /health` — Process liveness (`200`)
- `GET /ready` — MongoDB ping + advisory Redis status (`200` / `503`)

### Auth (`/api/v1/auth`)
- `POST /register` — Public; creates `member` (unknown keys such as `role` rejected with `400`).
- `POST /login` — Public (rate limited by `email + IP`); returns `{ accessToken, user }` and sets `HttpOnly` refresh cookie.
- `POST /refresh` — Cookie + `Origin` check; rotates refresh token (or honours 20s one-time grace window).
- `POST /logout` — Cookie + `Origin` check; revokes current session and clears cookie.
- `POST /logout-all` — Authenticated; revokes all user sessions and clears cookie.

### Users (`/api/v1/users`)
- `GET /me` — Authenticated; profile + `activeLoanCount`.
- `GET /` — Admin; paginated user directory.
- `PATCH /:id/status` — Admin; activate/deactivate `isActive` (revokes sessions + Redis denylist on deactivation).
- `PATCH /:id/role` — Admin; update role (`member | admin`).

### Inventory (`/api/v1/items`)
- `GET /` — Authenticated; filter by `category`, `search`, `inStock`, `includeRetired` (admin), paginated.
- `GET /:id` — Authenticated; single item (`400` bad ObjectId, `404` missing).
- `POST /` — Admin; creates item and initial `adjust` movement inside transaction.
- `PATCH /:id` — Admin; updates metadata and/or delta stock (`available += newTotal - oldTotal`, rejected `409` if negative).
- `POST /:id/retire` — Admin; sets `isActive: false`.
- `GET /:id/movements` — Admin; movement audit trail.

### Loans (`/api/v1/loans`)
- `POST /` — Authenticated; borrows item inside ACID transaction (`Idempotency-Key` supported: same payload replays original `201`, different payload returns `422`).
- `POST /:id/return` — Authenticated (owner or admin); returns active loan (`409` if already closed, `403` if non-owner member).
- `POST /:id/lost` — Admin; marks active loan lost (`totalQuantity -= qty`, `availableQuantity` unchanged).
- `GET /my` — Authenticated; cursor-paginated personal loans (`status`, `overdue=true`).
- `GET /` — Admin; cursor-paginated loans (`status`, `overdue=true`, `userId`, `itemId`).
- `POST /reconcile` — Admin; snapshot-read consistency verification.

### Analytics (`/api/v1/analytics`)
- `GET /summary` — Admin; cached dashboard summary (45s TTL).

## Open Questions

None.

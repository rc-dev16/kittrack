# 07 - Caching & Redis Design

- **Title:** KitTrack Redis Caching & Coordination
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Guiding Rule

Redis is strictly a disposable performance and coordination layer. It is **never** authoritative for inventory stock or loan state.

## Key Naming & TTLs

| Purpose | Key Pattern | TTL | Notes |
| --- | --- | --- | --- |
| Catalog static pages | `kittrack:v1:catalog:q:<sha256>` | `60s + random(0..10s)` | Caches static fields only; live availability merged from MongoDB |
| Admin analytics summary | `kittrack:v1:analytics:summary` | `45s` | Aggregation results for dashboard KPIs |
| Rate limit counters | `kittrack:v1:rl:login:*`, `kittrack:v1:rl:api:*` | Window length | Shared across all 3 Express instances |
| Access-token denylist | `kittrack:v1:denylist:user:<userId>` | Access token TTL (`10m`) | Blocks deactivated/demoted users immediately |

## Invalidation & Stampede Protection

- **Catalog invalidation**: Item create, update, or retire scans and deletes `kittrack:v1:catalog:*`. Borrowing or returning **never** invalidates the catalog cache because `availableQuantity`, `totalQuantity`, and `isActive` are always merged fresh from an indexed MongoDB read (`_id: { $in: ids }`).
- **Single-flight coalescing**: An in-process `Map<key, Promise>` deduplicates concurrent misses for the same catalog query key so only one MongoDB query runs per miss.

## Failure Policy (Fail-Open)

- Short `ioredis` timeouts (`connectTimeout: 500ms`, `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`).
- **Catalog / Analytics**: Fall through directly to MongoDB.
- **Login Rate Limiter**: Falls back to an in-memory `MemoryStore` when Redis is unavailable.
- **General API Limiter & Denylist**: Fail open when Redis is unreachable.

## Open Questions

None.

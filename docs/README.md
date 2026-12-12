# KitTrack Engineering Documentation

- **Title:** KitTrack Documentation Index
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Core Engineering Docs

| Document | Purpose |
| --- | --- |
| [01-requirements.md](./01-requirements.md) | Problem statement, roles, user stories, acceptance criteria, scope tiers |
| [02-architecture.md](./02-architecture.md) | System context, runtime topology, modular monolith layering, dependency rules |
| [03-data-model.md](./03-data-model.md) | MongoDB collections, invariants I1–I6, index plan, `explain()` verification |
| [04-api-spec.md](./04-api-spec.md) | `/api/v1` REST contract, Zod schemas, RFC 9457 error format, `Idempotency-Key` |
| [05-auth-design.md](./05-auth-design.md) | Token lifecycle, 20s grace window, reuse detection, single-origin cookies |
| [06-concurrency-and-consistency.md](./06-concurrency-and-consistency.md) | Conditional atomic writes, `withTransaction`, hot-row 503, reconciliation |
| [07-caching-redis.md](./07-caching-redis.md) | Redis catalog cache, stampede coalescing, rate limiting, denylist, fail-open |
| [08-test-plan.md](./08-test-plan.md) | Unit, integration, concurrency, Redis, and security test matrix |
| [09-load-test-plan.md](./09-load-test-plan.md) | k6 workload definition, thresholds, local multi-instance Compose setup |
| [10-security.md](./10-security.md) | OWASP API Top 10 checklist, trust boundaries, threat model |
| [11-operations.md](./11-operations.md) | Environment config, VPS Docker deployment, logging, health checks, recovery |
| [12-ai-development-code0.md](./12-ai-development-code0.md) | AI development experience using Code0 VS Code extension |
| [openapi.yaml](./openapi.yaml) | OpenAPI 3.0 machine-readable API specification |
| [known-limitations.md](./known-limitations.md) | Current v1 boundaries and future roadmap |

## Architecture Decision Records (ADRs)

- [001 - Modular Monolith](./adr/001-modular-monolith.md)
- [002 - Conditional Updates + Transactions](./adr/002-conditional-updates-and-transactions.md)
- [003 - Derived Overdue Status](./adr/003-derived-overdue-status.md)
- [004 - Rotating Refresh Tokens + Grace Window](./adr/004-rotating-refresh-tokens-grace-window.md)
- [005 - Single-Origin Deployment & Cookies](./adr/005-single-origin-cookies.md)
- [006 - Append-Only Stock Ledger](./adr/006-append-only-ledger.md)

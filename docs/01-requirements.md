# 01 - Requirements & Scope

- **Title:** KitTrack Requirements & Scope Tiers
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Problem Statement

Shared hardware clubs and IoT labs typically track equipment (ESP32 boards, LoRa modules, sensors, jumper kits) in paper logs, spreadsheets, or chat threads. Stock counts drift from physical reality, overdue loans go unnoticed, and simultaneous requests cause overselling or lost updates.

KitTrack provides a single authoritative inventory and borrowing record where:
- Members browse available stock, borrow items within policy limits, and return their loans.
- Admins manage items, adjust stock via auditable deltas, return on behalf of members, mark loans lost, inspect overdue items, and run snapshot reconciliation.
- Every stock mutation is atomic and recorded in an append-only ledger.

## Roles

- **Member (`member`)**: Registers, logs in, browses active catalog items, borrows available items, views active loans and borrowing history, and returns their own active loans.
- **Admin (`admin`)**: All member capabilities plus creating/editing/retiring items, delta-based stock adjustments, viewing all loans and overdue loans, returning any loan, marking active loans lost, activating/deactivating users, promoting/demoting roles, viewing analytics, and running reconciliation.

## Policy Configuration (Environment Variables)

| Setting | Default | Description |
| --- | --- | --- |
| `MAX_ACTIVE_LOANS_PER_USER` | `3` | Maximum simultaneous active loans per member/admin |
| `MAX_QTY_PER_LOAN` | `5` | Maximum quantity borrowed in a single loan |
| `MAX_LOAN_DAYS` | `14` | Maximum loan duration in days |
| `BLOCK_BORROW_IF_OVERDUE` | `true` | Reject new borrows if user has any overdue active loan |
| `LAB_TIMEZONE` | `UTC` | Timezone used to resolve `YYYY-MM-DD` due dates to `23:59:59.999` |

## Scope Tiers

| Tier | Features |
| --- | --- |
| **Must** | Custom auth (register, login, rotating refresh with 20s grace window & reuse detection, logout/logout-all, role middleware, seed admin); Item CRUD + delta stock edits + retirement; Transactional borrow, return, mark-lost, idempotency, derived overdue, stock ledger, reconciliation; All 6 concurrency signature tests + security tests; Neo-Bauhaus React frontend for all core member & admin workflows |
| **Should** | Redis fail-open catalog cache (static fields + live availability merge + single-flight coalescing) and rate limiting; Admin analytics summary endpoint & dashboard; Multi-instance Docker Compose behind `nginx` + VPS override; GitHub Actions CI; k6 local load test suite; OpenAPI 3.0 spec |
| **Could** *(Out of Scope for v1)* | Password reset console mailer stub; Per-item QR codes; Dedicated reconciliation UI page |

## Open Questions

None for v1 (all domain ambiguities resolved in Blueprint v2).

# ADR 001: Modular Monolith over Microservices

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
KitTrack has one developer, tight transactional coupling between inventory, users, and loans, and free/single-VPS hosting constraints.

## Decision
Build KitTrack as a modular monolith (`auth`, `users`, `inventory`, `loans`, `analytics`) inside one Express codebase with strict service-boundary imports.

## Consequences
- Modules share a single MongoDB transaction session without distributed 2PC or cross-service network latency.
- Clear boundaries allow extracting modules later if scaling demands change.

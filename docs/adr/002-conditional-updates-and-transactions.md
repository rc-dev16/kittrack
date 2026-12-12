# ADR 002: Conditional Atomic Updates + MongoDB Transactions

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Application-level read-then-write suffers from race conditions under concurrent borrows. Redis distributed locks introduce a second failure domain that can disagree with MongoDB after timeouts or crashes.

## Decision
Use conditional atomic updates (`$gte`, `$lt`, `status: 'active'` guards) inside MongoDB `session.withTransaction()` (`readConcern: snapshot`, `writeConcern: majority`).

## Consequences
- Stock and user loan limits cannot go negative or drift, even across multiple Express instances.
- Hot single-item contention serializes at the MongoDB document level and returns `503 Retry-After` when retries exhaust.

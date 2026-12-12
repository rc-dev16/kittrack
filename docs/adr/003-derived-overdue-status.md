# ADR 003: Derived Overdue Status

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Storing `overdue` as a persisted enum state requires background cron jobs and creates stale state windows and invalid state transitions.

## Decision
Store only `{ active, returned, lost }`. Compute overdue via query condition `{ status: 'active', dueDate: { $lt: now } }`, backed by compound indexes on `{ userId, status, dueDate }` and `{ status, dueDate }`.

## Consequences
- Overdue checks are always exact at query time with zero cron scheduler dependency.

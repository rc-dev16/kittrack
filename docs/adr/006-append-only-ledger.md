# ADR 006: Append-Only Stock Ledger Alongside Counters

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Mutable stock counters (`availableQuantity`, `totalQuantity`) provide fast reads but lose historical provenance and make silent drift hard to diagnose.

## Decision
Record every mutation (`borrow`, `return`, `adjust`, `lost`) as an append-only `StockMovements` document with `delta` (`availableQuantity` change) and `totalDelta` (`totalQuantity` change) in the same transaction as the item update.

## Consequences
- Full audit trail per item and exact snapshot-read reconciliation comparing stored counts, active loans, and ledger sums.

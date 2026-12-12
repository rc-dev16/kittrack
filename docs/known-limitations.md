# Known Limitations & Future Work

- **Title:** KitTrack v1 Known Limitations
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## v1 Boundaries

1. **Quantity-per-SKU tracking:** Units are tracked by integer quantity per equipment type, not individual physical unit serial numbers.
2. **Whole-loan returns only:** Partial returns (returning 1 of 3 borrowed units on a single loan) are out of scope for v1.
3. **No email delivery:** Overdue reminders and password reset emails are absent in v1.
4. **Hot-item write ceiling:** Simultaneous borrows targeting a single popular `Item` serialize inside MongoDB transactions; excess contention returns `503` with `Retry-After: 1` rather than corrupting stock.
5. **Fail-open Redis denylist:** When Redis is unreachable, deactivated users retain access until their 10-minute JWT expires (refresh tokens are revoked immediately in MongoDB).

## Future Work

- Per-unit asset tracking with QR codes
- Outbox + background worker for overdue email reminders
- Partial loan returns and reservation queues

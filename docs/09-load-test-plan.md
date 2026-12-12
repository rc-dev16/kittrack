# 09 - Load Test Plan

- **Title:** KitTrack Load & Contention Benchmark Plan
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Environment

Executed locally or on a staging host using Docker Compose (`nginx` + 3 Express containers + Redis + MongoDB replica set `rs0`) so benchmarks are reproducible.

## Workload Definition

- **Virtual Users (VUs):** Ramping `10 -> 100 -> 500 -> 1,000` VUs (`1–3s` think time), `1,200` VU spike, followed by a `100` VU hot-item contention test targeting a single `Item` document.
- **Traffic Mix:** `80%` reads (`GET /api/v1/items`, `GET /api/v1/loans/my`) / `20%` writes (`POST /api/v1/loans`, `POST /api/v1/loans/:id/return`).
- **Pre-Issued JWTs:** `kittrack-load.js` uses pre-issued JWTs to measure API & DB performance independently of `bcrypt` CPU saturation; `kittrack-login.js` benchmarks `/auth/login` separately.

## Thresholds

| Metric | Target |
| --- | --- |
| Read latency (`p95`) | `< 300 ms` |
| Write latency (`p95`) | `< 800 ms` |
| Unexpected non-`409`/`503` error rate | `< 1%` |

## Benchmark Results Template

*Populate after executing `k6 run server/load-tests/kittrack-load.js` against the running Docker Compose stack:*
- Throughput (`req/s`): _TBD on target Docker host_
- Read latency (`p50 / p95 / p99`): _TBD_
- Write latency (`p50 / p95 / p99`): _TBD_
- Expected `409` / `503` contention counts: _TBD_
- Observed bottleneck & mitigation notes: _TBD_

## Open Questions

None.

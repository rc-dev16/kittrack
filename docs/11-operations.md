# 11 - Operations & VPS Deployment Guide

- **Title:** KitTrack Operations Runbook
- **Version:** 1.1
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Shared InterServer VPS Topology (DuckDNS + Caddy + `webproxy`)

KitTrack runs alongside Mentor-Connect and Paperbase on the same 1-core InterServer VPS without compiling the frontend on the VPS:

1. **Ports 80 & 443** are owned by `mentor-connect-caddy-1`, which terminates automatic HTTPS for DuckDNS subdomains.
2. Add [Caddyfile.snippet](../Caddyfile.snippet) (`kittrack-hub.duckdns.org -> reverse_proxy kittrack-nginx:80`) to `MENTOR_CONNECT/Caddyfile` and reload Caddy.
3. **1-Core VPS Resource Budget (`docker-compose.vps.yml`)**:
   - `mongo` (`mongo:7`, `--replSet rs0 --wiredTigerCacheSizeGB 0.25`, `512m` limit) on `kittrack_internal`.
   - `redis` (`redis:7-alpine`, `--maxmemory 64mb`, `96m` limit) on `kittrack_internal`.
   - `kittrack-api` (`server/Dockerfile`, `256m` limit, `TRUST_PROXY_HOPS=2`, `COOKIE_SECURE=true`) on `kittrack_internal`.
   - `kittrack-nginx` (`nginx:1.27-alpine`, `64m` limit) serving pre-built `client/dist` and proxying `/api` on `kittrack_internal` + external `webproxy` (zero host ports).

## Automated GitHub Actions Deployment (`.github/workflows/deploy.yml`)

Required GitHub Repository Secrets:
- `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, optional `VPS_PORT`
- `JWT_ACCESS_SECRET` (>= 32 random chars)
- `ALLOWED_ORIGIN` (e.g. `https://kittrack-hub.duckdns.org`)
- `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`

On every push to `main`, CI builds `client/dist/`, packages `release.tar.gz`, SCPs it to `/opt/kittrack`, writes `/opt/kittrack/.env`, and executes `sudo bash /opt/kittrack/deploy.sh`.

First-deploy seed commands on the VPS:
```bash
docker exec kittrack-api npm run seed:admin
docker exec kittrack-api npm run seed:demo
```

## Health, Logging & Graceful Shutdown

- `/health`: Liveness check (`200 OK`).
- `/ready`: Verifies authoritative MongoDB ping (`503` if down) and reports advisory Redis status (`up` / `down`).
- **Logs:** Structured JSON via Pino (`10m × 3` Docker log rotation) with `X-Request-Id` and secret redaction.
- **Shutdown:** `SIGTERM` / `SIGINT` drains HTTP connections and closes Mongoose and Redis cleanly.

## Open Questions

None.

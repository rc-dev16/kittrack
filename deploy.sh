#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Error: .env file not found in $(pwd)."
  exit 1
fi

if [ ! -d client/dist ]; then
  echo "Error: client/dist not found. Build client locally or deploy via GitHub Actions release.tar.gz."
  exit 1
fi

# Ensure shared Caddy reverse-proxy network exists and connects Mentor-Connect's Caddy
docker network inspect webproxy >/dev/null 2>&1 || docker network create webproxy
if docker ps --format '{{.Names}}' | grep -q '^mentor-connect-caddy-1$'; then
  docker network connect webproxy mentor-connect-caddy-1 2>/dev/null || true
fi

echo "Starting KitTrack VPS containers..."
docker compose -f docker-compose.vps.yml up -d --build --remove-orphans

echo "Pruning dangling Docker images..."
docker image prune -f >/dev/null 2>&1 || true

echo "Waiting for KitTrack API readiness (/ready)..."
for i in $(seq 1 30); do
  if docker exec kittrack-api wget -qO- http://localhost:3000/ready 2>/dev/null | grep -q '"status":"ready"'; then
    echo "KitTrack VPS stack is ready."
    echo "Ensuring admin account is seeded..."
    docker exec kittrack-api npm run seed:admin
    exit 0
  fi
  sleep 2
done

echo "Error: KitTrack readiness check timed out."
docker compose -f docker-compose.vps.yml logs --tail=50 kittrack-api
exit 1

# ADR 005: Single-Origin Deployment & Strict Cookies

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Cross-site deployments break `SameSite=Lax`/`Strict` cookies and suffer from browser third-party cookie blocking.

## Decision
Serve the React build and proxy `/api` under one origin via `nginx`, using `HttpOnly; SameSite=Strict` refresh cookies plus `Origin` validation on cookie endpoints.

## Consequences
- Zero `localStorage` token exposure and strong CSRF protection across modern browsers.

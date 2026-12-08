# syntax=docker/dockerfile:1.7
#
# Nexora storefront + admin SPA, served as static files by an unprivileged Nginx (uid 101, port 8080).
# The build stage runs on the builder's own platform; only the small runtime stage is per-architecture,
# so multi-arch builds (linux/amd64, linux/arm64) need no emulation for the Vite build.
# Security headers and TLS live in the edge proxy (infrastructure/nginx), not here.

ARG NODE_IMAGE=node:24-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6

# ---------------------------------------------------------------------------- build
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
ENV CI=true

COPY package.json package-lock.json ./
# --ignore-scripts: no third-party install hooks run during the image build.
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund

COPY . .
RUN npm run build

# ---------------------------------------------------------------------------- runtime
FROM ${NGINX_IMAGE} AS runtime

LABEL org.opencontainers.image.title="nexora-frontend" \
      org.opencontainers.image.description="Nexora storefront and admin dashboard (React SPA)" \
      org.opencontainers.image.licenses="MIT"

# The base image can lag behind Alpine's security fixes (e.g. CVE-2026-111497 in brotli-libs), which fails
# the CI vulnerability gate. Upgrading the OS packages picks up the patched versions.
USER root
RUN apk upgrade --no-cache

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

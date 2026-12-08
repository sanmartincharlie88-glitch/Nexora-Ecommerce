# syntax=docker/dockerfile:1.7
# Nexora edge reverse proxy: unprivileged Nginx (uid 101) listening on 8080. Multi-arch base image.
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6
FROM ${NGINX_IMAGE}

LABEL org.opencontainers.image.title="nexora-proxy" \
      org.opencontainers.image.description="Nexora edge reverse proxy" \
      org.opencontainers.image.licenses="MIT"

# The base image can lag behind Alpine's security fixes (e.g. CVE-2026-111497 in brotli-libs), which fails
# the CI vulnerability gate. Upgrading the OS packages picks up the patched versions.
USER root
RUN apk upgrade --no-cache

COPY default.conf /etc/nginx/conf.d/default.conf

USER 101
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

# syntax=docker/dockerfile:1.7
# Nexora production proxy (behind an AWS ALB). Unprivileged Nginx (uid 101) on port 8080.
# Build args are baked into the config so the container can run with a read-only filesystem:
#   VPC_CIDR      the VPC range the load balancer lives in (trusted for X-Forwarded-For)
#   IMAGE_ORIGIN  the CloudFront origin serving product images, e.g. https://dxxxxxxxx.cloudfront.net
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6
FROM ${NGINX_IMAGE}

ARG VPC_CIDR=10.0.0.0/16
ARG IMAGE_ORIGIN=https://images.example.com

LABEL org.opencontainers.image.title="nexora-proxy-aws" \
      org.opencontainers.image.licenses="MIT"

COPY default.conf /etc/nginx/conf.d/default.conf
USER root
RUN case "$VPC_CIDR" in *[!0-9./]*|"") echo "invalid VPC_CIDR" >&2; exit 1;; esac \
 && case "$IMAGE_ORIGIN" in https://*) ;; *) echo "IMAGE_ORIGIN must be https://..." >&2; exit 1;; esac \
 && case "$IMAGE_ORIGIN" in *[\;\"\'\ ]*) echo "invalid IMAGE_ORIGIN" >&2; exit 1;; esac \
 && sed -i -e "s|__VPC_CIDR__|${VPC_CIDR}|" -e "s|__IMAGE_ORIGIN__|${IMAGE_ORIGIN}|" /etc/nginx/conf.d/default.conf \
 && ! grep -q "__[A-Z_]*__" /etc/nginx/conf.d/default.conf
# (nginx -t cannot run here: the upstream hosts "backend" and "frontend" only resolve inside Compose.)
USER 101
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

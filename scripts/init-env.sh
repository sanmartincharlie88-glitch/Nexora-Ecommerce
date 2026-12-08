#!/usr/bin/env bash
# Creates .env from .env.example with strong random secrets for local Docker Compose use.
# Refuses to overwrite an existing .env. Needs openssl.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ -e .env ]]; then
  echo ".env already exists; delete it first if you want new secrets." >&2
  exit 1
fi
command -v openssl > /dev/null || { echo "openssl is required" >&2; exit 1; }

hex() { openssl rand -hex "$1"; }

db_password="$(hex 24)"
root_password="$(hex 24)"
jwt_secret="$(openssl rand -base64 48 | tr -d '\n')"
# The password policy rejects passwords that contain the e-mail's local part ("admin", "customer").
admin_password="Nexora-$(hex 6)-1"
customer_password="Shopper-$(hex 6)-2"
webhook_secret="whsec_local_$(hex 24)"

umask 077
sed \
  -e "s|^DB_PASSWORD=.*|DB_PASSWORD=${db_password}|" \
  -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=${root_password}|" \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=${jwt_secret}|" \
  -e "s|^SEED_ADMIN_PASSWORD=.*|SEED_ADMIN_PASSWORD=${admin_password}|" \
  -e "s|^SEED_CUSTOMER_PASSWORD=.*|SEED_CUSTOMER_PASSWORD=${customer_password}|" \
  -e "s|^STRIPE_WEBHOOK_SECRET=.*|STRIPE_WEBHOOK_SECRET=${webhook_secret}|" \
  .env.example > .env

echo "Created .env (readable only by you)."
echo
echo "Demo accounts (dev profile):"
echo "  admin@nexora.local     ${admin_password}"
echo "  customer@nexora.local  ${customer_password}"
echo
echo "Next: docker compose up --build   then open http://localhost:8080"

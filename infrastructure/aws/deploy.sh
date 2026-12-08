#!/usr/bin/env bash
# Rolls out one Nexora release on the EC2 instance. Install as /opt/nexora/deploy.sh (root:root, 0750)
# next to compose.prod.yml and deploy.conf. Invoked by the "Nexora-Deploy" SSM document, which only
# accepts a 40-character commit SHA, or by hand:  sudo /opt/nexora/deploy.sh <git-sha>
# Rollback = run it again with the previous SHA (kept in /opt/nexora/previous-release).
set -euo pipefail

tag="${1:-}"
if [[ ! "$tag" =~ ^[0-9a-f]{40}$ ]]; then
  echo "usage: deploy.sh <40-character git commit sha>" >&2
  exit 2
fi

cd /opt/nexora
# Non-secret settings: AWS_REGION, ECR_REGISTRY, SECRET_ID (e.g. nexora/prod/app).
# shellcheck source=/dev/null
source /opt/nexora/deploy.conf

# Secrets go from Secrets Manager straight to tmpfs; they are never written to the instance's disk,
# never passed on a command line and never printed.
umask 077
install -d -m 700 /run/nexora
aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$SECRET_ID" \
    --query SecretString --output text \
  | jq -r 'to_entries[] | "\(.key)=\(.value)"' > /run/nexora/backend.env.next
mv /run/nexora/backend.env.next /run/nexora/backend.env

aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY" > /dev/null

export AWS_REGION ECR_REGISTRY IMAGE_TAG="$tag"
docker compose -f compose.prod.yml pull --quiet
docker compose -f compose.prod.yml up --detach --wait --wait-timeout 300 --remove-orphans

if [[ -f current-release ]]; then cp current-release previous-release; fi
echo "$tag" > current-release
docker image prune --force --filter "until=168h" > /dev/null
echo "Nexora ${tag} is live."

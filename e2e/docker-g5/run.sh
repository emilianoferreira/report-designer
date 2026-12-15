#!/usr/bin/env bash
# Run from repository root on a local Linux Docker engine. Never reuse a project.
set -euo pipefail
umask 077
work=$(mktemp -d "$HOME/rdg5XXXXXXXX")
project=$(basename "$work" | tr '[:upper:]' '[:lower:]')
export SECRETS_DIR="$work/private" PUBLIC_HOST=localhost
export IMAGE_PREFIX=${IMAGE_PREFIX:-$project} RELEASE_TAG=${RELEASE_TAG:-g5}
export HTTP_PORT=18651 HTTPS_PORT=18652 REDIRECT_PORT=18653
export TLS_CERT_FILE="$SECRETS_DIR/localhost.pem" TLS_KEY_FILE="$SECRETS_DIR/localhost.key"
export NODE_EXTRA_CA_CERTS="$SECRETS_DIR/mysql-ca.pem"
export MAINTENANCE_MODE=0 PREPRODUCTION_BIND=127.0.0.1
echo "Evidence $work / $project"
python3 deployment/init-dev.py "$SECRETS_DIR"
echo "networks: { data: { external: true, name: ${project}_data } }" > "$work/external.yaml"
base=(docker compose --env-file /dev/null -f deployment/compose.yaml)
dev() { "${base[@]}" -p "$project" -f deployment/development.compose.yaml "$@"; }
pre() { "${base[@]}" -p "${project}tls" -f deployment/preproduction.compose.yaml -f "$work/external.yaml" "$@"; }
check() { node --dns-result-order=ipv4first e2e/docker-g5/contract.mjs "$1"; }
up=(up -d --no-build --wait --wait-timeout 120)
trap 'pre stop; dev stop' EXIT
if [[ ${1:-} != --built ]]; then
  dev --profile tools build --no-cache
fi
dev "${up[@]}"
dev run --no-deps --rm -T provision < "$SECRETS_DIR/user.json"
pre "${up[@]}"
dev ps
pre ps
check initial
mkdir -p "$SECRETS_DIR/trusted/.pki/nssdb" "$SECRETS_DIR/untrusted"
trust="sql:$SECRETS_DIR/trusted/.pki/nssdb"
certutil -N --empty-password -d "$trust"
certutil -A -d "$trust" -n rd-g5 -t 'C,,' -i "$NODE_EXTRA_CA_CERTS"
sessions() { dev exec -T mysql mysql --defaults-extra-file=/run/secrets/client -BN -e 'SELECT COUNT(*) FROM designer_dev.auth_sessions'; }
before_login=$(sessions)
node e2e/docker-g5/https-browser.mjs < "$SECRETS_DIR/user.json"
# Exactly one successful HTTPS login. The blocked HTTP request must not create a session.
test "$(sessions)" -eq "$((before_login + 1))"
echo 'PASS HTTPS redirect and HTTP write blocked without session'
node e2e/docker-g5/browser.mjs < "$SECRETS_DIR/user.json"
sql() { dev exec -T mysql mysql --defaults-extra-file=/run/secrets/client "$@" -e 'SELECT 1'; }
sql
if sql --ssl-mode=DISABLED; then exit 1; fi
if sql --host=127.0.0.1 --protocol=TCP; then exit 1; fi
echo 'PASS MySQL rejects plaintext and client rejects wrong hostname'
dev stop mysql
check offline
dev "${up[@]}"
check persisted
pre "${up[@]}" --force-recreate --no-deps api-dotnet
pre "${up[@]}" --force-recreate --no-deps web
sleep 3
check persisted
before=$(dev ps -q mysql)
dev "${up[@]}" --force-recreate
test "$before" != "$(dev ps -q mysql)"
pre "${up[@]}" --force-recreate
check persisted
echo 'PASS G5'

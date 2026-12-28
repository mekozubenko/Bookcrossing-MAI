#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
host=$(sed -n 's/^SITE_HOST=//p' .env)
port=$(sed -n 's/^HTTPS_BIND=.*://p' .env)
set -- --fail --silent --show-error --max-time 15 --resolve "$host:$port:127.0.0.1"
if [ "$host" = localhost ]; then set -- "$@" --cacert .tls/fullchain.pem; fi
base="https://$host:$port"
curl "$@" "$base/" | grep -q 'id="root"'
curl "$@" "$base/users/api/channels/" | grep -q '"telegram"'
docker compose exec -T backend python manage.py migrate --check
echo "HTTPS, React, Django API and migrations OK"

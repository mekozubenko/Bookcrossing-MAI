#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
umask 077
host=${1:-localhost}
case "$host" in
  *[!A-Za-z0-9.-]*|[.-]*|*.) echo "Use a DNS hostname without port or scheme" >&2; exit 1 ;;
esac
if [ -e .env ]; then echo "Existing .env preserved" >&2; exit 1; fi
bind=0.0.0.0:443
if [ "$host" = localhost ]; then
  bind=127.0.0.1:8443
  mkdir -p .tls
  if [ -e .tls/privkey.pem ] || [ -e .tls/fullchain.pem ]; then echo "Existing TLS files preserved" >&2; exit 1; fi
  openssl req -x509 -newkey rsa:2048 -nodes -days 14 -subj /CN=localhost \
    -addext subjectAltName=DNS:localhost -keyout .tls/privkey.pem -out .tls/fullchain.pem
fi
key=$(openssl rand -hex 64)
admin=$(openssl rand -hex 32)
password=$(openssl rand -hex 32)
hook=$(openssl rand -hex 32)
set -C
cat > .env <<VARS
SITE_HOST=$host
HTTPS_BIND=$bind
TLS_DIR=./.tls
DJANGO_SECRET_KEY=$key
PG_ADMIN_PASSWORD=$admin
DB_PASSWORD=$password
TELEGRAM_WEBHOOK_SECRET=$hook
TELEGRAM_BOT_USERNAME=
TELEGRAM_BOT_TOKEN=
NOTIFICORE_API_KEY=
NOTIFICORE_SENDER=
NOTIFICORE_TEMPLATE_ID=
VARS

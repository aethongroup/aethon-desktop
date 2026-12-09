#!/usr/bin/env bash
# One-shot installer for a fresh Ubuntu/Debian server: Docker + firewall + IDENT + automatic HTTPS + daily backups.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash deploy/install.sh"; exit 1; }
cd "$(dirname "$0")"
HERE="$(pwd)"

[ -n "${DOMAIN:-}" ] || read -rp "Domain for IDENT (e.g. app.example.com): " DOMAIN
[ -n "${ACME_EMAIL:-}" ] || read -rp "Email for the HTTPS certificate: " ACME_EMAIL
[ -n "${DOMAIN:-}" ] || { echo "FAIL: no domain was given, so there is nothing to install"; exit 1; }
[ -n "${ACME_EMAIL:-}" ] || { echo "FAIL: no email was given, so no certificate can be requested"; exit 1; }
echo "$DOMAIN" | grep -Eq '^([a-z0-9-]+\.)+[a-z]{2,}$' || { echo "That does not look like a domain name."; exit 1; }
echo "$ACME_EMAIL" | grep -Eq '^[^ @]+@[^ @]+\.[^ @]+$' || { echo "That does not look like an email."; exit 1; }

if ! command -v docker >/dev/null 2>&1; then curl -fsSL https://get.docker.com | sh; fi
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is missing. Install the docker-compose-plugin package and run this again."; exit 1; }

if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null
fi

# The certificate can only be issued when the domain already points here.
MYIP="$(curl -fsS -m 10 https://api.ipify.org 2>/dev/null || true)"
DNSIP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1; exit}' || true)"
if [ -n "$MYIP" ] && [ "$MYIP" != "$DNSIP" ]; then
  echo "WARNING: $DOMAIN resolves to '${DNSIP:-nothing}' but this server is $MYIP."
  echo "Create an A record  $DOMAIN -> $MYIP  and wait for DNS, or HTTPS will fail."
  read -rp "Continue anyway? [y/N] " yn; [ "$yn" = y ] || [ "$yn" = Y ] || exit 1
fi

if [ ! -f .env ]; then
  umask 077
  cat > .env <<ENV
DOMAIN=$DOMAIN
ACME_EMAIL=$ACME_EMAIL
SENTRIX_PUBLIC_URL=https://$DOMAIN
SENTRIX_API_KEY=$(openssl rand -hex 32)
SENTRIX_ENC_KEY=$(openssl rand -hex 32)
ENV
  echo "Created $HERE/.env with fresh secrets. BACK UP SENTRIX_ENC_KEY somewhere safe: without it stored secrets cannot be decrypted."
else
  echo "Keeping the existing .env"
fi

if grep -q '^SENTRIX_IMAGE=' .env; then docker compose pull sentrix && docker compose up -d --no-build; else docker compose up -d --build; fi

echo "Waiting for IDENT to start..."
for _ in $(seq 1 40); do
  if docker compose exec -T sentrix node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then OK=1; break; fi
  sleep 3
done
[ "${OK:-0}" = 1 ] || { echo "IDENT did not become healthy. See: docker compose logs sentrix"; exit 1; }

cat > /etc/cron.d/sentrix-backup <<CRON
15 3 * * * root cd $HERE && docker compose exec -T sentrix node --disable-warning=ExperimentalWarning scripts/backup.js >> /var/log/sentrix-backup.log 2>&1
CRON
chmod 644 /etc/cron.d/sentrix-backup

API_KEY="$(grep '^SENTRIX_API_KEY=' .env | cut -d= -f2-)"
echo
echo "Done. Open https://$DOMAIN (the certificate may take a minute the first time)."
echo "First visit: enter this API key, then create the admin account:"
echo "  $API_KEY"
docker compose exec -T sentrix node scripts/check-deploy.js "https://$DOMAIN" "$API_KEY" || echo "(the outside check could not finish; run it again later, see DEPLOY.md)"
echo "Backups run daily at 03:15 into the sentrix-data volume. Copy them off this server too (see DEPLOY.md)."

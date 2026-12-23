#!/usr/bin/env bash
# ==============================================================================
# Idempotent Production Host Provisioner — Layanan Pensiunan (Ubuntu 24.04 LTS)
# Target: Hostinger KVM 2 / DR Replacement VPS
# Standards:
# - Pinned Node.js v24.22.2 verified via official Node.js SHASUMS256.txt
# - Isolated users: `layananpensiunan` (SSH operator) & `lpapp` (service daemon)
# - Zero secret printing: runtime.env generated on-host (0640 root:lpapp)
# - Certbot installed via Snap (provides snap.certbot.renew.timer for doctor)
# - Dual-surface Nginx ready (CRM/PWA on PUBLIC_HOST + isolated public-landing)
# ==============================================================================
set -euo pipefail
umask 022

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Run provision_ubuntu2404.sh as root (sudo)." >&2
  exit 1
fi

PUBLIC_HOST="${1:-srv2284314.hstgr.cloud}"
NODE_VER="24.22.2"
OPS_SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "[1/9] Verifying Ubuntu 24.04 LTS & setting timezone Asia/Jakarta..."
source /etc/os-release
if [[ "${ID:-}" != "ubuntu" || "${VERSION_ID:-}" != "24.04" ]]; then
  echo "ERROR: Expected Ubuntu 24.04, got ${PRETTY_NAME:-unknown}" >&2
  exit 1
fi
timedatectl set-timezone Asia/Jakarta || true

echo "[2/9] Installing core OS packages (nginx, sqlite3, gnupg, ufw, snapd, openssl)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg nginx openssl python3 sqlite3 ufw xz-utils snapd

echo "[3/9] Installing Certbot via Snap (for snap.certbot.renew.timer)..."
systemctl enable --now snapd.socket
snap wait system seed.loaded || true
if ! snap list certbot >/dev/null 2>&1; then
  snap install --classic certbot
fi
ln -sf /snap/bin/certbot /usr/bin/certbot
systemctl enable --now snap.certbot.renew.timer

echo "[4/9] Installing pinned Node.js v${NODE_VER} with official SHA-256 verification..."
CURRENT_NODE="$(/usr/bin/node --version 2>/dev/null || true)"
if [[ "${CURRENT_NODE}" != "v${NODE_VER}" ]]; then
  TMP_NODE_DIR="$(mktemp -d)"
  trap 'rm -rf "${TMP_NODE_DIR}"' EXIT
  TARBALL="node-v${NODE_VER}-linux-x64.tar.xz"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VER}/${TARBALL}" -o "${TMP_NODE_DIR}/${TARBALL}"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VER}/SHASUMS256.txt" -o "${TMP_NODE_DIR}/SHASUMS256.txt"
  (
    cd "${TMP_NODE_DIR}"
    grep "  ${TARBALL}\$" SHASUMS256.txt | sha256sum -c -
  )
  tar -xJf "${TMP_NODE_DIR}/${TARBALL}" -C /usr/local --strip-components=1
  rm -rf "${TMP_NODE_DIR}"
  trap - EXIT
fi
ln -sf /usr/local/bin/node /usr/bin/node
ln -sf /usr/local/bin/npm /usr/bin/npm
ln -sf /usr/local/bin/npx /usr/bin/npx
echo "Verified Node.js: $(/usr/bin/node --version)"

echo "[5/9] Creating isolated accounts (layananpensiunan operator & lpapp daemon)..."
if ! id -u layananpensiunan >/dev/null 2>&1; then
  useradd -m -s /bin/bash layananpensiunan
fi
install -d -o layananpensiunan -g layananpensiunan -m 0700 /home/layananpensiunan/.ssh
if [[ -f /root/.ssh/authorized_keys ]]; then
  cat /root/.ssh/authorized_keys >> /home/layananpensiunan/.ssh/authorized_keys
  sort -u /home/layananpensiunan/.ssh/authorized_keys -o /home/layananpensiunan/.ssh/authorized_keys
  chown layananpensiunan:layananpensiunan /home/layananpensiunan/.ssh/authorized_keys
  chmod 0600 /home/layananpensiunan/.ssh/authorized_keys
fi
cat >/etc/sudoers.d/90-layananpensiunan <<'EOF'
layananpensiunan ALL=(ALL) NOPASSWD:ALL
EOF
chmod 0440 /etc/sudoers.d/90-layananpensiunan

if ! id -u lpapp >/dev/null 2>&1; then
  useradd --system --home-dir /var/lib/layanan-pensiunan --create-home --shell /usr/sbin/nologin lpapp
fi
install -d -o lpapp -g lpapp -m 0750 /var/lib/layanan-pensiunan
install -d -o lpapp -g lpapp -m 0750 /var/lib/layanan-pensiunan/.pm2

echo "[6/9] Installing PM2 & hardened pm2-lpapp.service..."
if [[ ! -f /usr/local/lib/node_modules/pm2/bin/pm2 ]]; then
  npm install -g pm2@5 --omit=dev --no-audit --no-fund
fi
PM2_BIN="/usr/local/lib/node_modules/pm2/bin/pm2"
chmod 0755 "${PM2_BIN}"
ln -sf "${PM2_BIN}" /usr/local/bin/pm2
ln -sf "${PM2_BIN}" /usr/bin/pm2

cat >/etc/systemd/system/pm2-lpapp.service <<EOF
[Unit]
Description=PM2 process manager for lpapp (Layanan Pensiunan)
Documentation=https://pm2.keymetrics.io/
After=network.target

[Service]
Type=forking
User=lpapp
Group=lpapp
LimitNOFILE=infinity
LimitNPROC=infinity
LimitCORE=0
UMask=0077
Environment=PATH=/usr/local/bin:/usr/bin:/bin
Environment=PM2_HOME=/var/lib/layanan-pensiunan/.pm2
PIDFile=/var/lib/layanan-pensiunan/.pm2/pm2.pid
Restart=on-failure

ExecStart=${PM2_BIN} resurrect
ExecReload=${PM2_BIN} reload all
ExecStop=${PM2_BIN} kill

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable pm2-lpapp.service

echo "[7/9] Creating /srv/layanan-pensiunan hierarchy & /etc/layanan-pensiunan/runtime.env..."
install -d -o root -g root -m 0755 /srv/layanan-pensiunan
install -d -o root -g lpapp -m 0750 /srv/layanan-pensiunan/releases
install -d -o root -g lpapp -m 0750 /srv/layanan-pensiunan/releases/receipts
install -d -o root -g lpapp -m 0750 /srv/layanan-pensiunan/control
install -d -o root -g lpapp -m 0710 /srv/layanan-pensiunan/backup-staging
install -d -o root -g root -m 0700 /srv/layanan-pensiunan/backups
install -d -o lpapp -g lpapp -m 0750 /srv/layanan-pensiunan/shared
install -d -o lpapp -g lpapp -m 0700 /srv/layanan-pensiunan/shared/data
install -d -o root -g lpapp -m 0750 /etc/layanan-pensiunan

if [[ ! -f /etc/layanan-pensiunan/runtime.env ]]; then
  umask 027
  NEW_SECRET="$(openssl rand -hex 32)"
  cat >/etc/layanan-pensiunan/runtime.env <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=4000
TZ=Asia/Jakarta
JWT_SECRET=${NEW_SECRET}
EOF
  unset NEW_SECRET
  chown root:lpapp /etc/layanan-pensiunan/runtime.env
  chmod 0640 /etc/layanan-pensiunan/runtime.env
  umask 022
fi

cat >/etc/layanan-pensiunan/doctor.json <<EOF
{
  "public_host": "${PUBLIC_HOST}",
  "cert_path": "/etc/letsencrypt/live/${PUBLIC_HOST}/fullchain.pem"
}
EOF
chown root:root /etc/layanan-pensiunan/doctor.json
chmod 0644 /etc/layanan-pensiunan/doctor.json

echo "[8/9] Installing root-owned operations tools & backup timer..."
install -d -o root -g root -m 0755 /usr/local/lib/layanan-pensiunan/ops
install -o root -g root -m 0644 \
  "${OPS_SRC_DIR}/server_release.py" \
  "${OPS_SRC_DIR}/bootstrap_first_release.py" \
  "${OPS_SRC_DIR}/server_backup.py" \
  "${OPS_SRC_DIR}/server_doctor.py" \
  "${OPS_SRC_DIR}/server_export.py" \
  /usr/local/lib/layanan-pensiunan/ops/
install -o root -g root -m 0755 "${OPS_SRC_DIR}/lp-release" /usr/local/bin/lp-release
install -o root -g root -m 0644 "${OPS_SRC_DIR}/systemd/lp-backup.service" "${OPS_SRC_DIR}/systemd/lp-backup.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now lp-backup.timer

echo "[9/9] Configuring hardened Nginx (HTTP bootstrap ready for Certbot) & UFW firewall..."
install -d -o www-data -g www-data -m 0755 /var/www/lp-acme

cat >/etc/nginx/conf.d/lp-hardening.conf <<'EOF'
server_tokens off;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_types application/javascript text/css application/json image/svg+xml application/manifest+json text/plain;

upstream lp_backend {
    server 127.0.0.1:4000;
    keepalive 16;
}
EOF

rm -f /etc/nginx/sites-enabled/default

cat >/etc/nginx/sites-available/layanan-pensiunan-crm <<EOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name ${PUBLIC_HOST};

    client_max_body_size 15m;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/lp-acme;
        default_type "text/plain";
    }

    location ~* (?:/\.env|/\.git|\.php\$) {
        return 444;
    }

    location / {
        proxy_pass http://lp_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_hide_header X-Powered-By;
        proxy_read_timeout 90s;
    }
}
EOF

cat >/etc/nginx/sites-available/layanan-pensiunan-public <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name layananpensiunan.id www.layananpensiunan.id;

    client_max_body_size 1m;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/lp-acme;
        default_type "text/plain";
    }

    location ~* (?:/\.env|/\.git|\.php$) {
        return 444;
    }

    location = /api/public/leads {
        limit_except POST { deny all; }
        proxy_pass http://lp_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-LP-Surface "public-landing";
        proxy_hide_header X-Powered-By;
    }

    location = /api/public/config {
        limit_except GET HEAD { deny all; }
        proxy_pass http://lp_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-LP-Surface "public-landing";
        proxy_hide_header X-Powered-By;
    }

    location ^~ /api/ {
        return 404;
    }

    location / {
        proxy_pass http://lp_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-LP-Surface "public-landing";
        proxy_hide_header X-Powered-By;
    }
}
EOF

ln -sf /etc/nginx/sites-available/layanan-pensiunan-crm /etc/nginx/sites-enabled/layanan-pensiunan-crm
ln -sf /etc/nginx/sites-available/layanan-pensiunan-public /etc/nginx/sites-enabled/layanan-pensiunan-public
nginx -t
systemctl enable --now nginx
systemctl reload nginx

# Firewall UFW (SSH rate-limited + HTTP/HTTPS open)
ufw default deny incoming
ufw default allow outgoing
ufw limit 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Harden SSHD only if authorized_keys contains at least one public key
if [[ -s /home/layananpensiunan/.ssh/authorized_keys ]]; then
  cat >/etc/ssh/sshd_config.d/99-lp-hardening.conf <<'EOF'
PubkeyAuthentication yes
PasswordAuthentication no
PermitRootLogin prohibit-password
KbdInteractiveAuthentication no
EOF
  sshd -t && systemctl reload ssh
fi

echo "=== PROVISIONING COMPLETE FOR ${PUBLIC_HOST} ==="

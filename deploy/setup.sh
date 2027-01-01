#!/usr/bin/env bash
# One-time setup of the website on the server of Quadrant Reign. Safe to run again. See README.md.
#
#   sudo bash setup.sh [<deploy-public-key-file>]
#
# The key is only needed the first time. contact.mjs has to be next to this script.
# Expects Caddy, which comes from deploy/setup-server.sh of quadrant-reign. Creates one user:
#   deploy-website  SSH user for GitHub Actions, owns /var/www/softcapgames and has no other rights
#   softcapgames-contact.service   sends the contact form by email. The script asks for the mail account the first time and
#                   keeps it in /etc/softcapgames/contact.json, which only root can read. To change it, delete the file and
#                   run the script again. The code is not part of a deployment, so GitHub Actions never gets near the password.
# The other projects are not touched, apart from the line in the Caddyfile that imports /etc/caddy/sites, if it is missing.
# PRINT=site or PRINT=service only prints the Caddy site or the service and changes nothing.
set -euo pipefail

DOMAIN=www.softcapgames.com
REDIRECTS=(softcapgames.com softcapgames.de www.softcapgames.de)
APP=softcapgames
WEB_DIR=${TEST_WEB_DIR:-/var/www/$APP} # TEST_*: only for test/caddy.test.mjs
CONF_DIR=${TEST_CONF_DIR:-/etc/$APP}
DEPLOY_USER=deploy-website
CADDYFILE=/etc/caddy/Caddyfile
SITES_DIR=/etc/caddy/sites
LIB_DIR=/usr/local/lib/$APP
SERVICE=$APP-contact
CONTACT_PORT=${CONTACT_PORT:-18450} # only on this computer, another one if it is taken

step() { echo; echo "==> $*"; }
fail() { echo "$*" >&2; exit 1; }

# No access log: the privacy notice promises that none is kept
site() {
  local redirects
  printf -v redirects '%s, ' "${REDIRECTS[@]}"
  cat <<EOF
$DOMAIN {
	header {
		Strict-Transport-Security "max-age=31536000"
		Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		Cache-Control "no-cache"
		-Server
	}
	handle /imprint.json {
		root * $CONF_DIR
		file_server
	}
	handle /api/contact {
		reverse_proxy 127.0.0.1:$CONTACT_PORT
	}
	handle {
		root * $WEB_DIR/current
		encode zstd gzip
		file_server
	}
}

${redirects%, } {
	redir https://$DOMAIN{uri} permanent
}
EOF
}

# Runs as a user of its own that may not write anything and only gets a copy of the mail account
service() {
  cat <<EOF
[Unit]
Description=Contact form of the Soft Cap Games website
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
ExecStart=$(command -v node || echo /usr/local/bin/node) $LIB_DIR/contact.mjs
Environment=CONTACT_PORT=$CONTACT_PORT
LoadCredential=contact.json:$CONF_DIR/contact.json
Restart=always
RestartSec=5
DynamicUser=yes
ProtectSystem=strict
ProtectHome=yes
PrivateDevices=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
MemoryMax=192M
TasksMax=64

[Install]
WantedBy=multi-user.target
EOF
}

case "${PRINT:-}" in
  site) site; exit 0 ;;
  service) service; exit 0 ;;
esac

KEY_FILE=${1:-}
[ "$(id -u)" -eq 0 ] || fail "run as root"
if [ -n "$KEY_FILE" ]; then
  [ -s "$KEY_FILE" ] || fail "deploy key file $KEY_FILE is empty or missing"
  { [ "$(wc -l < "$KEY_FILE")" -le 1 ] && ssh-keygen -lf "$KEY_FILE" > /dev/null; } || fail "$KEY_FILE is not a single public key"
elif [ ! -s "$(getent passwd "$DEPLOY_USER" | cut -d: -f6)/.ssh/authorized_keys" ]; then
  fail "usage the first time: setup.sh <deploy-public-key-file>"
fi
CONTACT_CODE=$(dirname "$0")/contact.mjs
[ -s "$CONTACT_CODE" ] || fail "contact.mjs is missing next to this script"
{ command -v caddy > /dev/null && [ -f "$CADDYFILE" ]; } || fail "Caddy is missing, run setup-server.sh of quadrant-reign first"

# The uploads of GitHub Actions need it on both sides
command -v rsync > /dev/null || { step "rsync"; apt-get update -q && apt-get install -y -q rsync; }

step "User and folders"
id "$DEPLOY_USER" > /dev/null 2>&1 || useradd --create-home --user-group --shell /bin/bash "$DEPLOY_USER"
install -d -o root -g root -m 755 /var/www "$CONF_DIR"
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 755 "$WEB_DIR" "$WEB_DIR/releases"
DEPLOY_HOME=$(getent passwd "$DEPLOY_USER" | cut -d: -f6)
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 700 "$DEPLOY_HOME/.ssh" "$DEPLOY_HOME/incoming"
# restrict: commands and rsync only, no forwarding and no terminal
[ -z "$KEY_FILE" ] || sed 's/^/restrict /' "$KEY_FILE" > "$DEPLOY_HOME/.ssh/authorized_keys"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/.ssh/authorized_keys"
chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"

# Name and address of the operator stay out of the repository, Quadrant Reign already has them on this server
if [ ! -f "$CONF_DIR/imprint.json" ] && [ -f /etc/quadrant-reign/public/imprint.json ]; then
  install -o root -g root -m 644 /etc/quadrant-reign/public/imprint.json "$CONF_DIR/imprint.json"
fi
[ -f "$CONF_DIR/imprint.json" ] || echo "NOTE: $CONF_DIR/imprint.json is missing, the website shows no operator details without it"

step "Contact form"
command -v node > /dev/null || fail "Node.js is missing, run setup-server.sh of quadrant-reign first"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ] || fail "Node 18 or newer is needed, found $(node --version)"
command -v curl > /dev/null || fail "curl is missing"
install -d -o root -g root -m 755 "$LIB_DIR"
install -o root -g root -m 644 "$CONTACT_CODE" "$LIB_DIR/contact.mjs"
CONTACT_FILE=$CONF_DIR/contact.json
if [ ! -f "$CONTACT_FILE" ] && [ -t 0 ]; then
  echo "Mail account that sends the messages. Port 465 is often blocked on servers, 587 usually works."
  read -rp "Mail server, for example smtp.example.com: " MAIL_HOST
  read -rp "Port [587]: " MAIL_PORT
  read -rp "User name: " MAIL_USER
  read -rsp "Password (stays invisible): " MAIL_PASSWORD; echo
  read -rp "Sender address [$MAIL_USER]: " MAIL_FROM
  read -rp "Messages go to [${MAIL_FROM:-$MAIL_USER}]: " MAIL_TO
  NEW_CONF=$(mktemp -d)
  trap 'rm -rf "$NEW_CONF"' EXIT
  MAIL_PORT=${MAIL_PORT:-587} MAIL_FROM=${MAIL_FROM:-$MAIL_USER}
  MAIL_TO=${MAIL_TO:-$MAIL_FROM}
  export MAIL_HOST MAIL_PORT MAIL_USER MAIL_PASSWORD MAIL_FROM MAIL_TO
  node -e '
    const { MAIL_HOST: host, MAIL_PORT, MAIL_USER: user, MAIL_PASSWORD: password, MAIL_FROM: from, MAIL_TO: to } = process.env;
    console.log(JSON.stringify({ host, port: Number(MAIL_PORT), user, password, from, to }, null, 2))' > "$NEW_CONF/contact.json"
  unset MAIL_PASSWORD
  # Only an account that works is kept
  if CREDENTIALS_DIRECTORY=$NEW_CONF node "$LIB_DIR/contact.mjs" test; then
    install -o root -g root -m 600 "$NEW_CONF/contact.json" "$CONTACT_FILE"
  else
    echo "NOTE: the test message could not be sent, see above. Run this script again to enter the mail account once more."
  fi
fi
if [ -f "$CONTACT_FILE" ]; then
  # Taken by something else? The service itself may already run from an earlier setup.
  if ! systemctl is-active --quiet "$SERVICE" && [ -n "$(ss -ltnH "sport = :$CONTACT_PORT")" ]; then
    fail "port $CONTACT_PORT is taken, choose another one: CONTACT_PORT=<port> bash setup.sh ..."
  fi
  service > "/etc/systemd/system/$SERVICE.service"
  systemctl daemon-reload
  systemctl enable "$SERVICE"
  systemctl restart "$SERVICE"
else
  echo "NOTE: $CONTACT_FILE is missing, the contact form cannot send anything without it"
fi

step "Caddy site $DOMAIN"
BACKUP=$CADDYFILE.before-$APP
install -d -o root -g root -m 755 "$SITES_DIR"
SITE_FILE=$SITES_DIR/$APP.caddy
OLD_SITE=$(mktemp)
[ ! -f "$SITE_FILE" ] || cp "$SITE_FILE" "$OLD_SITE"
cp -p "$CADDYFILE" "$BACKUP"
site > "$SITE_FILE"
grep -qF "import $SITES_DIR/*.caddy" "$CADDYFILE" || printf '\nimport %s/*.caddy\n' "$SITES_DIR" >> "$CADDYFILE"
# The games run behind the same Caddy: anything that does not check out is taken back
if ! caddy validate --config "$CADDYFILE" --adapter caddyfile || ! systemctl reload caddy; then
  cp -p "$BACKUP" "$CADDYFILE"
  if [ -s "$OLD_SITE" ]; then cp "$OLD_SITE" "$SITE_FILE"; else rm -f "$SITE_FILE"; fi
  systemctl reload caddy || true
  fail "Caddy does not accept the site, the previous configuration is active again"
fi
rm -f "$OLD_SITE"

echo
echo "Done. Caddy now gets the certificates, the website appears with the first deployment."

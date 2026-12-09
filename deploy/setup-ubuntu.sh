#!/usr/bin/env bash
# Sets up the backend and the web app on a fresh Ubuntu 24.04 server
# (Oracle Cloud Always Free, or any other server). Run it from the extracted
# zoonotic-backend folder:
#
#   sudo bash deploy/setup-ubuntu.sh
#       -> http://<server IP>
#   sudo DOMAIN=yourname.duckdns.org EMAIL=you@example.com bash deploy/setup-ubuntu.sh
#       -> https://yourname.duckdns.org (free Let's Encrypt certificate)
#
# Run it again after you copy a newer version of the folder to the server:
# it updates the code and keeps the database, the .env file and the models.
#   sudo RESEED=1 bash deploy/setup-ubuntu.sh   -> also resets to the demo data
#
# What it installs: nginx, MySQL 8, PHP 8.3 (FPM), Composer, Python 3 venv
# with ml/requirements.txt, a cron entry for the scheduler.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP=/var/www/zoonotic
WEB="$APP/web"
DB_NAME=zoonotic_gensan
DB_USER=zoonotic
PHPV=8.3
DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"

say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }
svc() { # svc restart nginx  (systemd on a real server, "service" elsewhere)
  if [ -d /run/systemd/system ]; then systemctl "$1" "$2"; else service "$2" "$1"; fi
}
setenv() { # setenv KEY value  -> writes KEY=value in web/.env
  local k="$1" v="$2"
  if grep -q "^${k}=" "$WEB/.env"; then sed -i "s|^${k}=.*|${k}=${v}|" "$WEB/.env"; else printf '%s=%s\n' "$k" "$v" >> "$WEB/.env"; fi
}
artisan() { (cd "$WEB" && sudo -u www-data php artisan "$@"); }

[ "$(id -u)" = 0 ] || die "run it with sudo: sudo bash deploy/setup-ubuntu.sh"
[ -f "$SRC/web/artisan" ] && [ -d "$SRC/ml/zoonotic_ml" ] || die "run it from the extracted zoonotic-backend folder (the one with web/ and ml/)"
if [ -n "$DOMAIN" ] && [ -z "$EMAIL" ]; then die "with DOMAIN, also give EMAIL (Let's Encrypt sends certificate notices there)"; fi

# ---------------------------------------------------------------------------
say "1/9 Packages (takes a few minutes the first time)"
export DEBIAN_FRONTEND=noninteractive
if [ "${SKIP_APT:-0}" != 1 ]; then
  apt-get update -q
  apt-get install -y -q nginx mysql-server "php$PHPV-fpm" "php$PHPV-cli" "php$PHPV-mysql" "php$PHPV-mbstring" \
    "php$PHPV-xml" "php$PHPV-curl" "php$PHPV-zip" "php$PHPV-bcmath" "php$PHPV-intl" \
    composer unzip curl rsync cron python3-venv python3-pip openssl
fi

# ---------------------------------------------------------------------------
say "2/9 Memory: swap and a small MySQL on small servers"
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 2048 ] && ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Added 2 GB swap (this server has ${MEM_MB} MB of memory)."
fi
if [ "$MEM_MB" -lt 2048 ] && [ -d /etc/mysql/mysql.conf.d ] && [ ! -f /etc/mysql/mysql.conf.d/zz-zoonotic-small.cnf ]; then
  printf '[mysqld]\nperformance_schema = OFF\ninnodb_buffer_pool_size = 128M\nmax_connections = 40\n' > /etc/mysql/mysql.conf.d/zz-zoonotic-small.cnf
  svc restart mysql
fi

# ---------------------------------------------------------------------------
say "3/9 Code to $APP"
mkdir -p "$APP"
rsync -a --delete --exclude '.env' --exclude 'vendor/' --exclude 'storage/' --exclude 'node_modules/' "$SRC/web/" "$WEB/"
rsync -a --ignore-existing "$SRC/web/storage/" "$WEB/storage/"
rsync -a --delete --exclude '.venv/' --exclude 'artifacts/' --exclude '__pycache__/' "$SRC/ml/" "$APP/ml/"
mkdir -p "$WEB/storage/app/ml" "$WEB/bootstrap/cache"

# ---------------------------------------------------------------------------
say "4/9 Database"
FIRST_INSTALL=0
if [ ! -f "$WEB/.env" ]; then
  FIRST_INSTALL=1
  cp "$WEB/.env.example" "$WEB/.env"
  setenv DB_PASSWORD "$(openssl rand -hex 16)"
fi
DB_PASS=$(grep '^DB_PASSWORD=' "$WEB/.env" | cut -d= -f2-)
if [ "${SKIP_DB_SETUP:-0}" != 1 ]; then
  mysql -u root <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
fi

# ---------------------------------------------------------------------------
say "5/9 Settings (web/.env)"
PUBLIC_IP=$(curl -s --max-time 5 https://api.ipify.org || true)
HOST="${DOMAIN:-${PUBLIC_IP:-localhost}}"
SCHEME=$([ -n "$DOMAIN" ] && echo https || echo http)
setenv APP_ENV production
setenv APP_DEBUG false
setenv LOG_LEVEL warning
setenv APP_URL "$SCHEME://$HOST"
setenv DB_CONNECTION mysql
setenv DB_HOST "${DB_HOST:-127.0.0.1}"
setenv DB_PORT "${DB_PORT:-3306}"
setenv DB_DATABASE "$DB_NAME"
setenv DB_USERNAME "$DB_USER"
setenv QUEUE_CONNECTION sync
setenv ML_PYTHON "$APP/ml/.venv/bin/python"
setenv ML_PATH ../ml
setenv ML_ARTIFACTS storage/app/ml

# ---------------------------------------------------------------------------
say "6/9 PHP packages (Composer) and Python packages (XGBoost, SHAP)"
(cd "$WEB" && COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-interaction --no-progress)
[ -x "$APP/ml/.venv/bin/python" ] || python3 -m venv "$APP/ml/.venv"
"$APP/ml/.venv/bin/pip" install -q --no-cache-dir --upgrade pip
"$APP/ml/.venv/bin/pip" install -q --no-cache-dir -r "$APP/ml/requirements.txt"
chown -R www-data:www-data "$WEB/storage" "$WEB/bootstrap/cache"
chmod 640 "$WEB/.env" && chown root:www-data "$WEB/.env"

# ---------------------------------------------------------------------------
say "7/9 Tables, demo data and the first models"
grep -q '^APP_KEY=base64:' "$WEB/.env" || (cd "$WEB" && php artisan key:generate --force)
artisan config:clear
if [ "${RESEED:-0}" = 1 ]; then
  artisan migrate:fresh --seed --force   # RESEED=1: back to the demo data (deletes everything else)
  artisan ml:demo
elif [ "$FIRST_INSTALL" = 1 ]; then
  artisan migrate --force
  artisan db:seed --force
  artisan ml:demo
else
  artisan migrate --force
fi
artisan config:cache

# ---------------------------------------------------------------------------
say "8/9 Web server (nginx + PHP-FPM) and the scheduler"
cat > "/etc/php/$PHPV/fpm/conf.d/99-zoonotic.ini" <<'INI'
upload_max_filesize = 20M
post_max_size = 20M
max_execution_time = 300
memory_limit = 256M
INI
LISTEN6=$([ -f /proc/net/if_inet6 ] && echo 'listen [::]:80 default_server;' || true)
cat > /etc/nginx/sites-available/zoonotic <<NGINX
server {
    listen 80 default_server;
    $LISTEN6
    server_name ${DOMAIN:-_};
    root $WEB/public;
    index index.php index.html;
    client_max_body_size 20M;
    charset utf-8;

    location / {
        try_files \$uri \$uri/ /index.php?\$query_string;
    }
    location ~ \.php\$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php$PHPV-fpm.sock;
        fastcgi_param SCRIPT_FILENAME \$realpath_root\$fastcgi_script_name;
        fastcgi_read_timeout 300;   # model training waits for Python
    }
    location ~* \.(js|css|png|svg|ico|woff2?)\$ { expires 1h; access_log off; try_files \$uri =404; }
    location ~ /\.(?!well-known) { deny all; }
}
NGINX
ln -sf /etc/nginx/sites-available/zoonotic /etc/nginx/sites-enabled/zoonotic
rm -f /etc/nginx/sites-enabled/default
nginx -t
svc restart "php$PHPV-fpm"
svc restart nginx
echo "* * * * * www-data cd $WEB && php artisan schedule:run >> /dev/null 2>&1" > /etc/cron.d/zoonotic

# ---------------------------------------------------------------------------
say "9/9 Firewall: open ports 80 and 443"
# Oracle's Ubuntu images block everything but SSH with iptables rules.
if command -v iptables >/dev/null && iptables -S INPUT 2>/dev/null | grep -q -- '-j REJECT'; then
  for p in 80 443; do
    iptables -C INPUT -p tcp --dport $p -m state --state NEW -j ACCEPT 2>/dev/null || \
      iptables -I INPUT 5 -p tcp --dport $p -m state --state NEW -j ACCEPT
  done
  if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true; fi
fi
if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then ufw allow 'Nginx Full' >/dev/null; fi

if [ -n "$DOMAIN" ]; then
  say "HTTPS certificate for $DOMAIN"
  apt-get install -y -q certbot python3-certbot-nginx
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
fi

cat <<DONE

===================================================================
 Done. Open:  $SCHEME://$HOST
 Demo accounts (password Password123!): cho.admin, cesu.staff,
   centera.owner, centera.nurse, cho.nurse, patient.demo
 If the page does not open: in the Oracle Cloud console, add an
 ingress rule for TCP port 80 (and 443) to the subnet's security list.
 Logs: $WEB/storage/logs/laravel.log
 After changing web/.env:  cd $WEB && sudo -u www-data php artisan config:cache
===================================================================
DONE

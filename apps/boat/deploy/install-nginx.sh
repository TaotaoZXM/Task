#!/bin/bash
# Install BOAT's nginx snippet for https://www.myqingzhou.com/boat/
#
# BOAT is a sub-path app on the SAME host as qingzhou, so it does not own a
# domain, a certificate or a server block. TLS, DNS and the certificate stay
# with the existing www.myqingzhou.com server block (managed by qingzhou);
# this script only drops the location snippet in place and tells you the one
# line to add to that block.
#
# Safe to re-run. Never rewrites qingzhou's config automatically: a wrong edit
# there takes both apps down, so the include is left to you (one line).
#
# Usage (root or sudo-capable):
#   bash /opt/boat/deploy/install-nginx.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  exec sudo -E bash "$0" "$@"
fi

SNIPPETS_DIR="/etc/nginx/snippets"
SNIPPET_DST="$SNIPPETS_DIR/boat.conf"
INCLUDE_LINE="include $SNIPPET_DST;"

if [ -f /opt/boat/deploy/nginx-boat.conf ]; then
  SRC="/opt/boat/deploy/nginx-boat.conf"
else
  SRC="$(cd "$(dirname "$0")" && pwd)/nginx-boat.conf"
fi
if [ ! -f "$SRC" ]; then
  echo "缺少 $SRC。先把 BOAT 同步到 /opt/boat。" >&2
  exit 1
fi
if ! command -v nginx >/dev/null 2>&1; then
  echo "没有找到 nginx。" >&2
  exit 1
fi

install -Dm644 "$SRC" "$SNIPPET_DST"
echo "已安装: $SNIPPET_DST"

# The snippet must be included from the HTTPS server block that already owns
# myqingzhou.com, so look for candidate files instead of guessing a path.
CANDIDATES=""
for dir in /etc/nginx/conf.d /etc/nginx/sites-enabled /etc/nginx; do
  [ -d "$dir" ] || continue
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    grep -q "listen[[:space:]]*443" "$file" 2>/dev/null || continue
    grep -q "myqingzhou\.com" "$file" 2>/dev/null || continue
    CANDIDATES="$CANDIDATES$file"$'\n'
  done <<< "$(find "$dir" -maxdepth 1 -type f \( -name '*.conf' -o -name 'qingzhou' \) 2>/dev/null)"
done
CANDIDATES="$(printf '%s' "$CANDIDATES" | sort -u | sed '/^$/d')"

if grep -rqs "snippets/boat.conf" /etc/nginx/conf.d /etc/nginx/sites-enabled 2>/dev/null; then
  echo "snippet 已被现有配置 include。"
  if nginx -t; then
    systemctl reload nginx
    echo "nginx 已重载。"
  else
    echo "nginx -t 失败，未重载。先修好配置。" >&2
    exit 1
  fi
  echo
  echo "BOAT 应可通过 https://www.myqingzhou.com/boat/ 访问"
  echo "自检:  curl -sS https://www.myqingzhou.com/boat/api/health"
  exit 0
fi

echo
echo "snippet 已就位，但还没有被任何 server block 引用，因此尚未生效。"
echo "还需要一步：在下面文件的 HTTPS server block 里，location / { 之前加入一行"
echo
if [ -n "$CANDIDATES" ]; then
  echo "$CANDIDATES" | sed 's/^/  /'
else
  echo "  (没找到含 listen 443 + myqingzhou.com 的配置，请手动确认)"
fi
echo
echo "    $INCLUDE_LINE"
echo
echo "改完执行: nginx -t && systemctl reload nginx"
echo "再自检:   curl -sS https://www.myqingzhou.com/boat/api/health"

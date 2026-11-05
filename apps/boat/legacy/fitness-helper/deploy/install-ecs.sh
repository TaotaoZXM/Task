#!/usr/bin/env bash
# 在目标机器上由人执行。本仓库的开发流程不会 SSH 到任何主机。
# 只创建 C02 自己的目录、环境文件和 systemd 单元。
# 不要读取或修改轻舟（qingzhou）的路径、配置或进程。
set -euo pipefail

PREFIX=/opt/c02-fitness-helper
DATA=/var/lib/c02-fitness-helper
ENV_FILE=/etc/c02-fitness-helper.env
UNIT_NAME=c02-fitness-helper.service
UNIT_PATH=/etc/systemd/system/${UNIT_NAME}
PORT="${PORT:-3920}"
SOURCE="$(cd "$(dirname "$0")/.." && pwd)"

for target in "$PREFIX" "$DATA" "$ENV_FILE" "$UNIT_PATH"; do
  case "$target" in
    *qingzhou*|*轻舟*)
      echo "拒绝写入疑似轻舟路径: $target" >&2
      exit 1
      ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "需要 Node.js 22 或更新版本。本脚本不会改系统上其他服务。" >&2
  exit 1
fi

if command -v ss >/dev/null 2>&1; then
  if ss -ltn | awk '{print $4}' | grep -Eq ":${PORT}$"; then
    echo "端口 ${PORT} 已被占用。本脚本不会结束任何进程。请为 C02 换一个 PORT。" >&2
    exit 1
  fi
fi

if ! id c02 >/dev/null 2>&1; then
  useradd --system --home "$DATA" --shell /usr/sbin/nologin c02
fi

mkdir -p "$PREFIX" "$DATA/extra"
chown c02:c02 "$DATA"

if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete \
    --exclude node_modules \
    --exclude web/dist \
    --exclude data \
    --exclude .git \
    --exclude uploads \
    --exclude .env \
    "$SOURCE/" "$PREFIX/"
else
  tar -C "$SOURCE" \
    --exclude node_modules \
    --exclude web/dist \
    --exclude data \
    --exclude .git \
    --exclude uploads \
    --exclude .env \
    -cf - . | tar -C "$PREFIX" -xf -
fi

if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=${PORT}
DATA_DIR=${DATA}
SECRET=replace-me
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_BASE_URL=https://api.deepseek.com
COOKIE_SECURE=0
EOF
  chmod 600 "$ENV_FILE"
  echo "已写入 ${ENV_FILE}。请填 SECRET 和 DEEPSEEK_API_KEY 后再启动。"
fi

cp "$SOURCE/deploy/c02-fitness-helper.service" "$UNIT_PATH"
cd "$PREFIX"
npm ci
npm run build
chown -R c02:c02 "$DATA"

systemctl daemon-reload
systemctl enable "$UNIT_NAME"
systemctl restart "$UNIT_NAME"
systemctl --no-pager --full status "$UNIT_NAME" || true
echo "C02 监听端口 ${PORT}，数据在 ${DATA}。没有改动其他应用。"

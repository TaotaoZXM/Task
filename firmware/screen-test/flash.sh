#!/bin/bash
# 编译 + 烧录 + 打开串口，一条命令。
#   bash flash.sh                 自动找端口
#   bash flash.sh /dev/cu.xxxx    手动指定端口
cd "$(dirname "$0")" || exit 1

# 去掉 conda，避免和 IDF 的 Python 冲突
unset CONDA_PREFIX CONDA_DEFAULT_ENV CONDA_SHLVL CONDA_PYTHON_EXE _CE_CONDA _CE_M
PATH=$(printf '%s' "$PATH" | tr ':' '\n' | grep -v -i -E 'conda|miniforge|mambaforge' | paste -sd: -)
export PATH

IDF_EXPORT="$HOME/esp/esp-idf-v5.4/export.sh"
if [ ! -f "$IDF_EXPORT" ]; then
  echo "找不到 $IDF_EXPORT，请确认 ESP-IDF v5.4 装在 ~/esp/esp-idf-v5.4"
  exit 1
fi
if ! . "$IDF_EXPORT" >/dev/null 2>&1; then
  echo "IDF 环境加载失败，报错如下，请发给我："
  . "$IDF_EXPORT"
  exit 1
fi

find_port() {
  ls /dev/cu.usbmodem* /dev/cu.usbserial* /dev/cu.wchusbserial* /dev/cu.SLAB_USBtoUART* 2>/dev/null | head -1
}

PORT="${1:-$(find_port)}"
if [ -z "$PORT" ]; then
  echo "没有找到串口。确认 USB 线能传数据、已插好，然后重试。当前 /dev/cu.*："
  ls /dev/cu.*
  exit 1
fi
echo ">>> 端口：$PORT"

[ -f sdkconfig ] || idf.py set-target esp32s3 || exit 1
idf.py build || { echo ">>> 编译失败，把上面最后的报错发给我"; exit 1; }

if ! idf.py -p "$PORT" -b 460800 flash; then
  echo
  echo ">>> 烧录失败。按住板子上的 BOOT，点一下 RST，松开 BOOT，再运行一次：bash flash.sh"
  exit 1
fi

# 复位后端口名可能变，等一下重新找
sleep 2
[ -n "$1" ] || PORT="$(find_port)"
echo ">>> 打开串口 $PORT，退出按 Ctrl+]"
idf.py -p "$PORT" monitor

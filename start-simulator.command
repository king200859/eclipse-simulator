#!/bin/zsh
set -euo pipefail

# Locate project directory relative to this script
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

# Ensure common macOS Node/npm paths are available even when double-clicked from Finder
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
fi

echo "=========================================="
echo "  食 · 光影实验室（天文现象模拟器）启动器"
echo "=========================================="
echo "项目目录: $PROJECT_DIR"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "❌ 未检测到 Node.js / npm，请先安装 Node.js (>= 22.13.0)。"
  read -r "?按回车键退出..."
  exit 1
fi

echo "Node 版本: $(node -v)"

# Install dependencies automatically if missing
if [ ! -d "$PROJECT_DIR/node_modules" ]; then
  echo "📦 首次运行，正在安装依赖..."
  npm install
fi

echo "🚀 正在启动本地服务器，就绪后会自动打开浏览器（按 Ctrl + C 停止）..."

LOG_FILE="$(mktemp -t eclipse-simulator.XXXXXX.log)"
SERVER_PID=""
WATCHER_PID=""

cleanup() {
  trap - EXIT INT TERM
  if [ -n "$WATCHER_PID" ]; then
    kill "$WATCHER_PID" 2>/dev/null || true
  fi
  if [ -n "$SERVER_PID" ]; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
  rm -f "$LOG_FILE"
}
trap cleanup EXIT INT TERM

# Watch server output and open browser as soon as the local URL is printed
(
  opened=0
  for _ in {1..120}; do
    if [ -f "$LOG_FILE" ]; then
      url="$(grep -Eo 'https?://(localhost|127\.0\.0\.1):[0-9]+/?' "$LOG_FILE" | head -n 1 || true)"
      if [ -n "$url" ]; then
        echo ""
        echo "✅ 服务已就绪，正在浏览器打开: $url"
        open "$url" 2>/dev/null || true
        opened=1
        break
      fi
    fi
    sleep 0.5
  done
  if [ "$opened" -eq 0 ]; then
    echo "⚠️ 等待超时，请查看上方终端日志中的 Local 地址手动打开。"
  fi
) &
WATCHER_PID=$!

# Run dev server directly so $! tracks the server process cleanly on Ctrl+C
npm run dev > >(tee "$LOG_FILE") 2>&1 &
SERVER_PID=$!
wait "$SERVER_PID"

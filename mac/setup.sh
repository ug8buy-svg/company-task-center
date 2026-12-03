#!/usr/bin/env bash
# 公司任務中心 — Mac 從零啟動輔助腳本
# 尚未在真正的 Mac 環境上實測過，只做過 `bash -n` 語法檢查。
# 用法：在專案根目錄執行 `bash mac/setup.sh`
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "=== 公司任務中心 — Mac 啟動輔助腳本 ==="
echo "專案目錄：$PROJECT_ROOT"
echo

echo "[1/4] 檢查 Node.js 版本..."
if ! command -v node >/dev/null 2>&1; then
  echo "找不到 node，請先安裝 Node.js（建議 20.x LTS，跟 Windows 開發機一致）。"
  exit 1
fi
NODE_VERSION="$(node -v)"
echo "目前 Node 版本：${NODE_VERSION}（Windows 開發機當時是 v20.20.2，建議盡量接近）"
echo

echo "[2/4] 檢查 .env 是否存在..."
if [ -f "$PROJECT_ROOT/.env" ]; then
  echo ".env 已存在，略過提示。"
else
  echo "⚠️ 找不到 .env，請手動建立，內容見 HANDOFF.md 第 6 節，需要以下 4 個變數："
  echo "   VITE_SUPABASE_URL"
  echo "   VITE_SUPABASE_ANON_KEY"
  echo "   VITE_PIN_CODE"
  echo "   VITE_SITE_PIN"
  echo "   （值請向劉姐取得，或從 Windows 原機器的 .env 複製過來，不要寫進任何會進 git 的檔案）"
fi
echo

echo "[3/4] 安裝 npm 依賴..."
npm install
echo

echo "[4/4] 還需要手動完成的步驟（這個腳本不會自動做，因為需要互動式瀏覽器授權）："
echo "  1. npx supabase login"
echo "  2. npx supabase link --project-ref qvmhcglheoeudxzqrlyv"
echo "  3. npx vercel link   （選擇既有專案 company-task-center）"
echo
echo "完成以上步驟後，可用 \`npm run dev\` 啟動本機開發伺服器，"
echo "或參考 HANDOFF.md 第 10 節做完整驗收。"

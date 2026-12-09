#!/bin/sh
# 로컬 서버를 띄우고 E2E 테스트를 돌린 뒤 서버를 내립니다.
# 사용: sh tests/run-local.sh [테스트 파일]
set -e
cd "$(dirname "$0")/.."
[ -d /workspace/tools/node-v22.14.0-linux-x64/bin ] && export PATH=/workspace/tools/node-v22.14.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/tools-libs/root/usr/lib/x86_64-linux-gnu:/workspace/tools-libs/root/lib/x86_64-linux-gnu

TEST_FILE=${1:-tests/e2e.mjs}
PORT=${PORT:-8787}

if ! curl -s -m 2 "http://127.0.0.1:${PORT}/health" | grep -q '"ok":true'; then
  node node_modules/wrangler/bin/wrangler.js dev --ip 127.0.0.1 --port "$PORT" --var TEST_MODE:1 > /tmp/cozy-wdev.log 2>&1 &
  SRV=$!
  trap 'kill $SRV 2>/dev/null || true' EXIT INT TERM
  i=0
  until curl -s -m 2 "http://127.0.0.1:${PORT}/health" | grep -q '"ok":true'; do
    i=$((i+1)); [ "$i" -gt 40 ] && { echo "서버가 뜨지 않았습니다"; tail -20 /tmp/cozy-wdev.log; exit 1; }
    sleep 1
  done
fi

BASE="http://127.0.0.1:${PORT}" node "$TEST_FILE"

#!/bin/sh
# wrangler 없이 로컬 서버(tests/local-server.mjs)를 띄워 v17 테스트를 돌립니다.
# 사용: sh tests/run-v17.sh tests/v17-api.mjs
set -e
cd "$(dirname "$0")/.."
# 브라우저 테스트용 공유 라이브러리(run-local.sh 와 같음) — 있으면 씁니다.
[ -d /workspace/tools-libs/root ] && export LD_LIBRARY_PATH=/workspace/tools-libs/root/usr/lib/x86_64-linux-gnu:/workspace/tools-libs/root/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}
PORT=${PORT:-8799}
node tests/local-server.mjs "$PORT" > /tmp/cozy-v17-local.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT INT TERM
i=0
until curl -s -m 2 "http://127.0.0.1:${PORT}/health" | grep -q '"ok":true'; do
  i=$((i+1)); [ "$i" -gt 20 ] && { echo "로컬 서버가 뜨지 않았습니다"; cat /tmp/cozy-v17-local.log; exit 1; }
  sleep 0.5
done
BASE="http://127.0.0.1:${PORT}" node "$1"

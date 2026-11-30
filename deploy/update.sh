#!/bin/bash
# 새 코드 반영: git pull → 새 스키마 실행 → 의존성 → 화면 빌드 → 백엔드 재시작.  실행: sudo update
set -euo pipefail
APP=/opt/roomsearch
[ "$(id -u)" = 0 ] || { echo "sudo update 로 실행하세요."; exit 1; }
sudo -u ubuntu git -C "$APP" pull --ff-only
for f in schema.sql schema-ai.sql schema-chat.sql schema-verify.sql; do   # 모두 IF NOT EXISTS 라 다시 실행해도 안전
  [ -f "$APP/backend/$f" ] && mysql < "$APP/backend/$f"
done
sudo -u ubuntu bash -lc "cd $APP/backend && (npm ci --omit=dev || npm install --omit=dev)"
sudo -u ubuntu bash -lc "cd $APP/frontend && (npm ci || npm install) && npm run build"
sudo -u ubuntu bash -lc "pm2 restart roomsearch-api --update-env && pm2 save"
echo "업데이트 완료: $(sudo -u ubuntu git -C "$APP" log --oneline -1)"

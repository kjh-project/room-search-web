#!/bin/bash
# 키 입력 → .env 저장 → 화면 빌드 → 백엔드 재시작.  실행: sudo setup-keys
# 비워 두고 Enter 를 누르면 그 항목은 건너뛰고(기존 값 유지) 다음으로 넘어간다.
# 비밀 값(시크릿)은 입력해도 화면에 보이지 않는다.
set -euo pipefail
APP=/opt/roomsearch
DOMAIN=roomsearch.duckdns.org
BE=$APP/backend/.env
FE=$APP/frontend/.env
[ "$(id -u)" = 0 ] || { echo "sudo setup-keys 로 실행하세요."; exit 1; }
touch "$FE"

# .env 의 KEY=VALUE 를 바꾸거나 없으면 추가
setkv() {
  local file=$1 key=$2 val=$3
  if grep -q "^$key=" "$file"; then
    local tmp; tmp=$(mktemp)
    awk -v k="$key" -v v="$val" 'BEGIN{FS=OFS="="} $1==k{print k"="v; next} {print}' "$file" > "$tmp" && cat "$tmp" > "$file" && rm -f "$tmp"
  else
    echo "$key=$val" >> "$file"
  fi
}
getkv() { grep -m1 "^$2=" "$1" 2>/dev/null | cut -d= -f2- || true; }

ask() {  # ask <설명> <secret:0|1> → 입력값 (빈 값 가능)
  local v
  if [ "$2" = 1 ]; then read -rsp "$1: " v; echo >&2; else read -rp "$1: " v; fi
  printf '%s' "$v" | tr -d '[:space:]'
}

echo "== 자취방 탐색기 키 설정 (빈칸 Enter = 건너뛰기) =="
v=$(ask "카카오 REST API 키" 0);           [ -n "$v" ] && setkv "$BE" KAKAO_REST_API_KEY "$v" && setkv "$FE" VITE_KAKAO_REST_KEY "$v"
v=$(ask "카카오 JavaScript 키" 0);         [ -n "$v" ] && setkv "$FE" VITE_KAKAO_JS_KEY "$v"
v=$(ask "카카오 Client Secret (사용 안 하면 Enter)" 1); [ -n "$v" ] && setkv "$BE" KAKAO_CLIENT_SECRET "$v"
v=$(ask "구글 OAuth 클라이언트 ID" 0);     [ -n "$v" ] && setkv "$BE" GOOGLE_CLIENT_ID "$v" && setkv "$FE" VITE_GOOGLE_CLIENT_ID "$v"
v=$(ask "구글 OAuth 클라이언트 보안 비밀번호" 1); [ -n "$v" ] && setkv "$BE" GOOGLE_CLIENT_SECRET "$v"
v=$(ask "GA4 측정 ID (G-로 시작)" 0);      [ -n "$v" ] && setkv "$FE" VITE_GA_MEASUREMENT_ID "$v"
v=$(ask "Gemini API 키 (없으면 Enter)" 1); [ -n "$v" ] && setkv "$BE" GEMINI_API_KEY "$v"
if [ -n "$(getkv "$BE" GEMINI_API_KEY)" ] && [ -z "$(getkv "$BE" GEMINI_MODEL)" ]; then
  v=$(ask "Gemini 모델 이름 (예: gemini-2.5-flash)" 0); [ -n "$v" ] && setkv "$BE" GEMINI_MODEL "$v"
fi
v=$(ask "공공데이터포털 API 키 (실거래가 수집용, 없으면 Enter)" 1); [ -n "$v" ] && setkv "$BE" PUBLIC_DATA_API_KEY "$v"

setkv "$FE" VITE_USE_MOCK false
chmod 600 "$BE" "$FE"; chown ubuntu:ubuntu "$BE" "$FE"

echo "== 화면 빌드 중 (1~3분) =="
sudo -u ubuntu bash -lc "cd $APP/frontend && npm run build"
echo "== 백엔드 재시작 =="
sudo -u ubuntu bash -lc "pm2 restart roomsearch-api --update-env && pm2 save"

if [ -n "$(getkv "$BE" PUBLIC_DATA_API_KEY)" ]; then
  read -rp "부산 16개 구 실거래가(최근 12개월)를 지금 수집할까요? (y/N) " yn
  [ "$yn" = y ] && sudo -u ubuntu bash -lc "cd $APP/backend && node scripts/collect-prices.js busan 12"
fi

echo
echo "완료! 설정된 항목:"
for k in KAKAO_REST_API_KEY KAKAO_CLIENT_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GEMINI_API_KEY GEMINI_MODEL PUBLIC_DATA_API_KEY; do
  [ -n "$(getkv "$BE" $k)" ] && echo "  ✔ $k" || echo "  - $k (비어 있음)"
done
echo "다음: HTTPS 가 아직이면 'sudo https', 로그인 후 관리자 지정은 'sudo make-admin'"

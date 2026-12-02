#!/usr/bin/env bash
# 서버 보안 보강 (nginx): 요청 횟수 제한 + 보안 헤더 + nginx 버전 숨김
#   sudo bash /opt/roomsearch/deploy/harden.sh
# 여러 번 실행해도 결과는 같다. 설정 검사(nginx -t)에 실패하면 원래대로 되돌린다.
set -euo pipefail

SITE=/etc/nginx/sites-available/roomsearch
LIMITS=/etc/nginx/conf.d/roomsearch-limits.conf
SNIPPET=/etc/nginx/snippets/roomsearch-security.conf
[ -f "$SITE" ] || { echo "nginx 사이트 설정($SITE)이 없습니다."; exit 1; }

BACKUP=$(mktemp -d)
cp "$SITE" "$BACKUP/site"
[ -f "$LIMITS" ] && cp "$LIMITS" "$BACKUP/limits"
[ -f "$SNIPPET" ] && cp "$SNIPPET" "$BACKUP/snippet"
rollback() {
  echo "설정 검사 실패 → 원래 설정으로 되돌립니다."
  cp "$BACKUP/site" "$SITE"
  if [ -f "$BACKUP/limits" ]; then cp "$BACKUP/limits" "$LIMITS"; else rm -f "$LIMITS"; fi
  if [ -f "$BACKUP/snippet" ]; then cp "$BACKUP/snippet" "$SNIPPET"; else rm -f "$SNIPPET"; fi
  nginx -t && (systemctl reload nginx 2>/dev/null || nginx -s reload)
  exit 1
}

# 1) 요청 횟수 제한 구역 (IP 하나 기준. 발표장처럼 여러 명이 같은 와이파이를 써도 막히지 않게 넉넉히)
cat > "$LIMITS" <<'EOF'
# 자취방 탐색기 — 요청 횟수 제한 (deploy/harden.sh 가 만든 파일)
limit_req_zone $binary_remote_addr zone=rs_api:10m rate=30r/s;     # API 전체
limit_req_zone $binary_remote_addr zone=rs_auth:10m rate=30r/m;    # 로그인
limit_req_zone $binary_remote_addr zone=rs_report:10m rate=20r/m;  # 허위 매물 신고
limit_req_status 429;
server_tokens off;                                                  # 오류 화면에 nginx 버전 숨김
EOF

# 2) 보안 헤더 + 로그인·신고 전용 제한 (server 블록 안에 포함)
mkdir -p "$(dirname "$SNIPPET")"
cat > "$SNIPPET" <<'EOF'
# 자취방 탐색기 — 보안 헤더 + 로그인·신고 요청 제한 (deploy/harden.sh 가 만든 파일)
add_header X-Frame-Options "SAMEORIGIN" always;                        # 다른 사이트가 틀 안에 몰래 띄우기 방지
add_header X-Content-Type-Options "nosniff" always;                    # 파일 종류 속이기 방지
add_header Referrer-Policy "strict-origin-when-cross-origin" always;   # 다른 사이트로 주소 전체 안 넘김
add_header Permissions-Policy "camera=(), microphone=(), payment=()" always;
add_header Strict-Transport-Security "max-age=15552000" always;        # 항상 HTTPS 로만 접속

location /api/auth/ {
    limit_req zone=rs_auth burst=30 nodelay;
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme;
}
location ~ ^/api/listings/[0-9]+/report$ {
    limit_req zone=rs_report burst=10 nodelay;
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme;
}
EOF

# 3) 사이트 설정에 연결 (이미 연결돼 있으면 건너뜀)
if ! grep -q 'snippets/roomsearch-security.conf' "$SITE"; then
  # 화면·API 를 내보내는 server 블록(= client_max_body_size 가 있는 블록)에만 넣는다
  sed -i 's|^\(\s*\)client_max_body_size 12M;.*$|&\n\1include snippets/roomsearch-security.conf;|' "$SITE"
fi
if ! grep -q 'zone=rs_api' "$SITE"; then
  sed -i 's|location /api/\(\s*\){ proxy_pass|location /api/\1{ limit_req zone=rs_api burst=100 nodelay; proxy_pass|' "$SITE"
fi

nginx -t || rollback
systemctl reload nginx 2>/dev/null || nginx -s reload
rm -rf "$BACKUP"
echo "=== 보안 보강 완료: 요청 횟수 제한 + 보안 헤더 적용 ==="
grep -n 'roomsearch-security\|zone=rs_api' "$SITE"

#!/bin/bash
# ============================================================================
# 자취방 탐색기 EC2 첫 부팅 자동 설정 (Ubuntu 24.04, EC2 "사용자 데이터"에 붙여 넣기)
#  - Node 22, MariaDB, Nginx, pm2, certbot 설치
#  - 저장소 내려받기 → DB 생성·스키마 실행 → 백엔드 실행 → Nginx 연결
#  - API 키는 여기 넣지 않는다. 설치가 끝나면 서버에서 setup-keys.sh 를 실행해 직접 입력
# 진행 기록: /var/log/roomsearch-setup.log  /  완료 표시: /opt/roomsearch/.setup-done
# ============================================================================
set -euxo pipefail
exec > >(tee -a /var/log/roomsearch-setup.log) 2>&1

DOMAIN=roomsearch.duckdns.org
REPO=https://github.com/kjh-project/room-search-web.git
BRANCH=feature/junhee-chat          # PR 머지 후에는 main 으로 바꿔도 됨
APP=/opt/roomsearch
APP_USER=ubuntu
export DEBIAN_FRONTEND=noninteractive

# ---- 메모리 1GB 서버라 프론트 빌드 중 멈추지 않게 스왑 2GB ----
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
timedatectl set-timezone Asia/Seoul

# ---- 패키지 ----
apt-get update
apt-get install -y ca-certificates curl git nginx mariadb-server certbot python3-certbot-nginx openssl
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
npm install -g pm2

# ---- 코드 ----
git clone --branch "$BRANCH" "$REPO" "$APP"
chown -R $APP_USER:$APP_USER "$APP"

# ---- DB: 앱 전용 계정 + 무작위 비밀번호 (외부 접속 불가, localhost 만) ----
DB_PASS=$(openssl rand -hex 16)
JWT=$(openssl rand -hex 32)
systemctl enable --now mariadb
mysql -e "CREATE USER IF NOT EXISTS 'roomsearch'@'localhost' IDENTIFIED BY '$DB_PASS';"
for f in schema.sql schema-ai.sql schema-chat.sql schema-verify.sql; do mysql < "$APP/backend/$f"; done
mysql -e "GRANT ALL PRIVILEGES ON jachwi.* TO 'roomsearch'@'localhost'; FLUSH PRIVILEGES;"

# ---- 백엔드 .env (키 없는 기본값만. 키는 setup-keys.sh 가 채움) ----
cat > "$APP/backend/.env" <<EOF
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=roomsearch
DB_PASSWORD=$DB_PASS
DB_NAME=jachwi
JWT_SECRET=$JWT
JWT_EXPIRES_IN=2h
ALLOWED_REDIRECT_URIS=https://$DOMAIN/oauth/kakao,https://$DOMAIN/oauth/google
EOF
chmod 600 "$APP/backend/.env"
chown $APP_USER:$APP_USER "$APP/backend/.env"

sudo -u $APP_USER bash -lc "cd $APP/backend && npm ci --omit=dev || npm install --omit=dev"
sudo -u $APP_USER bash -lc "cd $APP/frontend && (npm ci || npm install)"

# ---- 백엔드 상시 실행 (꺼지면 자동 재시작, 서버 재부팅 후에도 자동 시작) ----
sudo -u $APP_USER bash -lc "cd $APP/backend && pm2 start src/app.js --name roomsearch-api --max-memory-restart 300M && pm2 save"
env PATH=$PATH:/usr/bin pm2 startup systemd -u $APP_USER --hp /home/$APP_USER

# ---- Nginx: 화면 파일 + /api·/uploads 는 백엔드로 ----
mkdir -p "$APP/frontend/dist"
echo '<!doctype html><meta charset="utf-8"><p>설치 중입니다. setup-keys.sh 를 실행하면 화면이 올라갑니다.</p>' > "$APP/frontend/dist/index.html"
chown -R $APP_USER:$APP_USER "$APP/frontend/dist"
chmod o+x /opt "$APP" "$APP/frontend"
cat > /etc/nginx/sites-available/roomsearch <<EOF
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 12M;          # 사진 5MB, 인증 서류 10MB

    root $APP/frontend/dist;
    index index.html;

    location /api/     { proxy_pass http://127.0.0.1:4000; proxy_set_header Host \$host; proxy_set_header X-Real-IP \$remote_addr; proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto \$scheme; }
    location /uploads/ { proxy_pass http://127.0.0.1:4000; }
    location /assets/  { expires 30d; add_header Cache-Control "public, immutable"; }
    location /         { try_files \$uri \$uri/ /index.html; }   # 새로고침해도 화면 경로 유지
}
EOF
ln -sf /etc/nginx/sites-available/roomsearch /etc/nginx/sites-enabled/roomsearch
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
bash "$APP/deploy/harden.sh" || echo '보안 보강(harden.sh) 실패 — 나중에 sudo harden 으로 다시 실행'

# ---- 서버에서 쓸 도우미 스크립트 바로가기 ----
for s in setup-keys.sh https.sh make-admin.sh update.sh harden.sh; do
  [ -f "$APP/deploy/$s" ] && chmod +x "$APP/deploy/$s" && ln -sf "$APP/deploy/$s" /usr/local/bin/${s%.sh}
done

touch "$APP/.setup-done"
echo "=== 설치 완료: 이제 'sudo setup-keys' 를 실행하세요 ==="

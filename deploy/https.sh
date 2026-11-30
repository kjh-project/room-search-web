#!/bin/bash
# HTTPS 인증서 발급 (Let's Encrypt, 90일마다 자동 갱신).  실행: sudo https
# 먼저 DuckDNS 에서 roomsearch.duckdns.org 가 이 서버의 탄력적 IP 를 가리키고 있어야 한다.
set -euo pipefail
DOMAIN=roomsearch.duckdns.org
[ "$(id -u)" = 0 ] || { echo "sudo https 로 실행하세요."; exit 1; }
MYIP=$(curl -s -m 5 https://checkip.amazonaws.com || true)
DNSIP=$(getent hosts "$DOMAIN" | awk '{print $1}' | head -1)
echo "이 서버 IP: $MYIP / $DOMAIN → $DNSIP"
if [ -n "$MYIP" ] && [ "$MYIP" != "$DNSIP" ]; then
  echo "도메인이 아직 이 서버를 가리키지 않아요. DuckDNS 에서 IP 를 $MYIP 로 바꾸고 1~2분 뒤 다시 실행하세요."; exit 1
fi
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
systemctl reload nginx
echo "완료: https://$DOMAIN"

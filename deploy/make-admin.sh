#!/bin/bash
# 가입한 사용자 목록을 보여 주고, 고른 번호를 관리자로 지정.  실행: sudo make-admin
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "sudo make-admin 으로 실행하세요."; exit 1; }
mysql jachwi -e "SELECT u.id, u.provider, u.nickname, u.created_at, IF(a.user_id IS NULL,'','관리자') AS admin
                 FROM users u LEFT JOIN admins a ON a.user_id = u.id ORDER BY u.id;"
read -rp "관리자로 지정할 사용자 id (취소는 Enter): " id
[[ "$id" =~ ^[0-9]+$ ]] || { echo "취소했어요."; exit 0; }
mysql jachwi -e "INSERT IGNORE INTO admins (user_id) VALUES ($id);"
echo "완료: $id 번 사용자가 관리자예요. 그 계정으로 다시 로그인(또는 새로고침)하면 '관리자' 메뉴가 보여요."

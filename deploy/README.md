# 배포 안내 (AWS EC2 + DuckDNS + HTTPS)

운영 주소: https://roomsearch.duckdns.org  (EC2 `roomsearch`, 서울 리전, 탄력적 IP 43.200.213.181)

## 처음 서버 만들 때
1. EC2 인스턴스 시작: Ubuntu 24.04 LTS, t3.micro, 저장소 20GB
2. 보안 그룹 인바운드: 22(SSH), 80(HTTP), 443(HTTPS)
3. 고급 세부 정보 → 사용자 데이터에 `user-data.sh` 내용을 붙여 넣기
   (아래 도우미 명령까지 서버에 설치하려면 4개 스크립트를 함께 넣은 버전을 사용)
4. 탄력적 IP 할당 → 인스턴스에 연결 → DuckDNS 에서 도메인 IP 변경
5. 서버 터미널(EC2 Instance Connect)에서 순서대로:
   - `sudo https`       HTTPS 인증서 발급 (자동 갱신)
   - `sudo setup-keys`  카카오·구글·GA·Gemini·공공데이터 키 입력 → 화면 빌드 → 재시작

## 평소에 쓰는 명령 (서버 터미널)
| 명령 | 하는 일 |
|---|---|
| `sudo update` | GitHub 최신 코드 받기 → 새 스키마 → 빌드 → 재시작 |
| `sudo setup-keys` | 키 다시 입력/추가 (빈칸 Enter = 기존 값 유지) |
| `sudo make-admin` | 가입한 사용자 중 관리자 지정 |
| `sudo harden` (또는 `sudo bash /opt/roomsearch/deploy/harden.sh`) | 보안 보강: 요청 횟수 제한(로그인·신고·API) + 보안 헤더 + nginx 버전 숨김. 여러 번 실행해도 같음 |
| `pm2 logs roomsearch-api` | 백엔드 로그 보기 |

## 키를 넣어야 하는 콘솔 설정
- 카카오: JavaScript 키 → JS SDK 도메인 `https://roomsearch.duckdns.org`,
  REST API 키 → 로그인 리다이렉트 URI `https://roomsearch.duckdns.org/oauth/kakao`
- 구글: 승인된 JavaScript 원본 `https://roomsearch.duckdns.org`,
  승인된 리디렉션 URI `https://roomsearch.duckdns.org/oauth/google`

키·비밀번호는 GitHub 에 올리지 말고 서버 `.env` 에만 둡니다.

## 보안 그룹 (2026-12-02 변경)
- 80·443: 전체 허용 (웹 접속)
- 22(SSH): **EC2 Instance Connect 접두사 목록(com.amazonaws.ap-northeast-2.ec2-instance-connect)만 허용** — 브라우저 터미널(EC2 Instance Connect)로만 접속 가능.
  내 PC에서 키 파일로 직접 SSH 하려면 보안 그룹에 "내 IP"로 22번 규칙을 잠깐 추가한다.

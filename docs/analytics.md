# GA4 사용자 행동 분석 (SFR-011) — 담당 최준희

측정 ID: `G-H9E19H2BS1` (서버 `frontend/.env` 의 `VITE_GA_MEASUREMENT_ID`)

## 수집 이벤트

| 이벤트 | 언제 | 파라미터 |
|---|---|---|
| `page_view` | 화면 이동 | page_path (쿼리스트링 제거) |
| `login` | 로그인 성공 | method (kakao·google) |
| `pick_center` | 학교·생활권·내 바로가기 선택 | center (부산대, 서면 …, 내 바로가기는 `my_place`) |
| `add_my_place` / `remove_my_place` | 내 바로가기(⭐) 추가·삭제 | count (장소 이름은 안 보냄) |
| `search_center` | 중심지 검색 | result_count (검색어는 안 보냄) |
| `change_radius` | 반경 변경 | radius, center |
| `apply_filter` | 필터 변경 (1초 뒤 1회) | room_type, sort, max_rent_band, has_max_deposit, verified (`all`·`user`·`listing`) |
| `toggle_layer` | 지하철·편의점·마트 표시 켜기/끄기 | layer, on |
| `view_listing` | 매물 상세 열기 | listing_id, room_type, rent_band, distance_band, owner_verified (`listing` 매물 인증 / `user` 사용자 인증 / `no`) |
| `apply_listing_verification` | 매물 인증 신청 | doc_type |
| `share_listing` | 매물 링크 공유 버튼 | method (`copy` 복사 / `share` 휴대폰 공유 창) |
| `open_shared_listing` | 공유 링크로 들어옴 | result (`ok` / `not_found`) |
| `compare_listings` | 찜 매물 비교표 열기 | count (2·3) |
| `welcome_show` / `welcome_pick` / `welcome_skip` / `welcome_reopen` | 첫 방문 환영 카드 표시·학교 선택·닫기·다시 열기 | center (welcome_pick) |
| `delete_account` | 회원 탈퇴 완료 | listings (같이 삭제된 매물 수) |
| `review_listing_verification` | 관리자 매물 인증 승인·반려 | result |
| `view_price_verdict` | 시세 판정 표시 | verdict (cheaper·similar·pricier), pct_band |
| `change_price_period` | 시세 기간 6/12개월 | months |
| `view_ai_comment` / `view_ai_checklist` | AI 결과 표시 | listing_id, cached |
| `add_favorite` / `remove_favorite` | 찜 / 찜 해제 | listing_id, room_type, rent_band |
| `start_chat` / `send_message` | 문의 시작 / 메시지 전송 | listing_id / role (내용은 안 보냄) |
| `report_listing` | 허위 매물 신고 | reason (분류만) |
| `submit_listing` | 매물 등록 | room_type, has_image |
| `apply_verification` | 집주인 인증 신청 | doc_type |
| `review_verification` | 관리자 인증 심사 | result (approved·rejected) |
| `moderate_listing` | 관리자 신고 매물 처리 | action (restore·delete) |

개인정보는 보내지 않는다: 닉네임·이메일·검색어·메시지 내용·신고 상세 내용 제외, 금액·거리는 구간으로만.

## GA4 에서 파라미터별로 보려면 (맞춤 측정기준 등록)
GA4 관리 → 데이터 표시 → 맞춤 정의 → **맞춤 측정기준 만들기** (범위: 이벤트)

`center`, `radius`, `room_type`, `rent_band`, `distance_band`, `owner_verified`, `verdict`, `layer`, `method`, `reason`, `result`, `action`, `sort`, `max_rent_band`

등록 이후 들어온 데이터부터 보고서에 표시된다 (표준 보고서는 반영까지 최대 24~48시간, 실시간 보고서는 바로).

## 주요 이벤트(전환)로 표시할 것
`login`, `add_favorite`, `start_chat`, `submit_listing`

## 발표용 분석 예시 (탐색 → 자유 형식)
- 어느 학교 주변을 가장 많이 찾나: 측정기준 `center`, 측정항목 이벤트 수 (이벤트 `pick_center`)
- 어떤 매물이 찜으로 이어지나: `view_listing` → `add_favorite` 유입경로 탐색, `rent_band`·`room_type` 별 비교
- 시세 판정과 행동: `verdict` 별 `add_favorite`·`start_chat` 비율

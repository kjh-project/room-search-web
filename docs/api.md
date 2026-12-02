# 백엔드 API 명세

- 서버 주소: `http://퍼블릭IP:4000` (EC2를 껐다 켜면 IP가 바뀝니다. 바뀌면 카톡으로 알려드립니다.)
- 금액 단위는 만원, 면적은 ㎡, `distance`는 미터입니다.
- 로그인이 필요한 API는 헤더에 `Authorization: Bearer <토큰>`을 보냅니다.
- 오류는 항상 `{"error":"메시지"}` 형태입니다.
- 이미지는 `서버주소 + image_path`로 접근합니다. 예: `http://서버:4000/uploads/abc.png`

## 중심지 검색

`GET /api/places/search?query=동의대`

- 응답: `[{name, address, roadAddress, category, lat, lng}]` (최대 5개, 전국 대상)

## 매물

### 반경 조회
`GET /api/listings?lat=&lng=&radius=1000`

- 선택: `minDeposit`, `maxDeposit`, `minRent`, `maxRent`, `roomType`, `sort=distance|price`
- 응답: `[{id, title, address, lat, lng, lawd_cd, deposit, rent, area, room_type, image_path, distance}]` (최대 200개)

### 상세
`GET /api/listings/:id` — 매물 전체 정보 (`description`, `contact_public`, `report_count` 등 포함)

### 등록 (로그인, multipart/form-data)
`POST /api/listings`

| 필드 | 설명 |
|---|---|
| title, address | 필수 |
| deposit, rent, area | 필수, 숫자 (만원, ㎡) |
| room_type | 원룸 / 투룸 / 오피스텔 / 기타 |
| description, contact_public | 선택 (`contact_public`은 1 또는 0) |
| image | 선택, jpg/png/webp, 5MB 이하 |

- 응답: `201 {id, warning}` — 월세가 지역 시세와 크게 다르면 `warning`에 문구가 들어가고, 아니면 `null`입니다.

### 내 매물 / 수정 / 삭제 / 신고 (로그인)
| API | 설명 |
|---|---|
| `GET /api/listings/mine` | 내 매물 목록 |
| `PUT /api/listings/:id` | 본인만. multipart, 바뀐 필드만 보내면 됨 → `{ok:true}` |
| `DELETE /api/listings/:id` | 본인만 → `{ok:true}` |
| `POST /api/listings/:id/report` | JSON `{"reason":"..."}` → `{ok:true}`. 이미 신고했으면 409, 본인 매물이면 400 |

## 시세 (그래프용)

`GET /api/prices/trend?lawdCd=26230&months=12`

- 응답: `[{ym:"2025-12", avg_rent, avg_deposit, count}]` (오래된 달 → 최근 달 순)
- 부산 16개 구·군이 모두 들어 있습니다. `lawdCd`는 매물의 `lawd_cd`를 그대로 쓰면 됩니다.
- 마지막 달은 신고가 덜 들어와 `count`가 적을 수 있습니다.

## AI

### 코멘트
`GET /api/ai/comment/:매물id`

```json
{
  "listingId": 1,
  "comment": "…",
  "cached": false,
  "basis": {
    "market": { "months": 6, "avgRent": 44, "avgDeposit": 1810, "samples": 3072, "oldest": 41, "latest": 43 },
    "infra": [ { "label": "편의점", "radius": 500, "count": 11, "nearestM": 8 } ]
  }
}
```
`basis.market`과 `basis.infra`는 데이터가 없으면 `null`입니다.

### 체크리스트
`GET /api/ai/checklist/:매물id`

- 응답: `{listingId, items:[{category, text}], cached}` — `category`는 시설 / 계약 / 안전 / 비용 / 주변
- 처음 부르면 몇 초 걸리므로 로딩 표시가 필요합니다. 같은 매물은 이후 바로 응답합니다(7일 캐시).
- IP당 분당 20회 제한(429), AI 오류 시 502를 돌려줍니다.

## 로그인

| API | 설명 |
|---|---|
| `POST /api/auth/:provider` | `{code, redirectUri}` → `{token, user}` |
| `GET /api/me` | 로그인 필요 → `user` |

## 부산 지역코드 (lawdCd)

| 구·군 | 코드 | 구·군 | 코드 |
|---|---|---|---|
| 중구 | 26110 | 남구 | 26290 |
| 서구 | 26140 | 북구 | 26320 |
| 동구 | 26170 | 해운대구 | 26350 |
| 영도구 | 26200 | 사하구 | 26380 |
| 부산진구 | 26230 | 금정구 | 26410 |
| 동래구 | 26260 | 강서구 | 26440 |
| 연제구 | 26470 | 수영구 | 26500 |
| 사상구 | 26530 | 기장군 | 26710 |

## 채팅 (세입자 ↔ 집주인, 로그인 필요)

DB: `schema-chat.sql` 실행 (chat_rooms, chat_messages). 실시간 연결 대신 프론트가 3초마다 새 메시지를 가져옵니다(폴링).

| API | 설명 |
|---|---|
| `POST /api/chats` | `{listingId}` → 채팅방 열기(없으면 생성). 본인 매물이면 400 |
| `GET /api/chats` | 내 채팅방 목록 `[{id, listing, role, other:{id,nickname,role}, lastMessage, lastMessageAt, unread}]` |
| `GET /api/chats/unread` | `{count}` 전체 안 읽은 메시지 수 (헤더 배지) |
| `GET /api/chats/:roomId` | 채팅방 정보 (`myLastRead`, `otherLastRead` 포함) |
| `GET /api/chats/:roomId/messages?after=<id>` | `{messages:[{id, sender_id, body, created_at}], otherLastRead}` — `after` 이후만. 처음엔 최근 50개 |
| `POST /api/chats/:roomId/messages` | `{body}` (1~1000자) → `201 message`. 사용자당 분당 30개 제한(429) |
| `POST /api/chats/:roomId/read` | `{lastId}` → 그 메시지까지 읽음 처리 |

- 채팅방 참여자(세입자·집주인)가 아니면 403을 돌려줍니다.

---

## 집주인 인증 · 관리자 (준희)

DB: `schema-verify.sql` 실행 필요 (schema.sql → schema-ai.sql → schema-chat.sql → **schema-verify.sql** 순서).
관리자 지정: `INSERT INTO admins (user_id) VALUES (<users.id>);`

증빙 서류는 공개 폴더(`uploads`)가 아니라 `backend/private/verifications`에 저장되고, 관리자만 받을 수 있습니다.
승인·반려하는 순간 서류 파일은 삭제됩니다.

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/api/verifications` | 로그인 | multipart: `doc`(jpg·png·webp·pdf, 10MB), `docType`, `note` → `201 {id, status:'pending'}` · 심사 중/이미 인증이면 409 |
| GET | `/api/verifications/me` | 로그인 | `{status: none\|pending\|approved\|rejected, docType, rejectReason, createdAt, reviewedAt}` |
| GET | `/api/admin/verifications?status=pending` | 관리자 | 신청 목록 (닉네임, 서류 종류, 메모, 등록 매물 수) |
| GET | `/api/admin/verifications/:id/doc` | 관리자 | 서류 파일 (심사 후엔 404) |
| POST | `/api/admin/verifications/:id/approve` | 관리자 | 승인 · 이미 처리됐으면 409 |
| POST | `/api/admin/verifications/:id/reject` | 관리자 | `{reason}` 필수 · 반려된 사용자는 다시 신청 가능 |
| GET | `/api/admin/reported` | 관리자 | 신고된 매물 (`report_count`, `hidden`, 최근 사유 5개) |
| POST | `/api/admin/listings/:id/restore` | 관리자 | 신고 기록 삭제 → 다시 노출 |
| DELETE | `/api/admin/listings/:id` | 관리자 | 허위 매물 삭제 (사진 파일도 삭제) |

관리자가 아니면 `/api/admin/*`는 403입니다.

**기존 API 변경 사항**
- `GET /api/me`: `is_admin`, `verified` 필드 추가
- `GET /api/listings`, `GET /api/listings/:id`: `owner_verified`(인증 집주인 여부) 추가
- 신고 3건 이상(`REPORT_HIDE_THRESHOLD`) 매물은 `GET /api/listings`에서 빠지고, `GET /api/listings/:id`는 등록자·관리자가 아니면 404
- `GET /api/listings/mine`: `hidden` 필드 추가 (내 매물이 숨김 처리됐는지)

---

## 매물 등록 심사 (준희)

- **인증 집주인**(또는 관리자)이 등록·수정한 매물 → 심사 없이 바로 공개 (`review_status: approved`)
- **미인증 집주인**이 등록·수정한 매물 → **관리자 승인 후에만** 목록·지도에 공개 (`pending`)
- 집주인 인증이 승인되면 그 사람의 `pending` 매물도 함께 공개 (승인 응답의 `listingsApproved` = 공개된 개수)
- 목록(`GET /api/listings`)은 인증 집주인 매물을 먼저, 그 안에서 거리순/가격순으로 정렬
DB: `schema-verify.sql` 의 `listing_reviews` 테이블 (`sudo update` 가 자동 실행). 이 표에 행이 없는 기존 매물은 승인된 것으로 본다.

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/admin/listings?status=pending` | 관리자 | 심사 목록 (pending·approved·rejected). 사진, 가격, 지역 평균 월세(`area_avg_rent`), 등록자, 인증 여부 포함 |
| POST | `/api/admin/listings/:id/approve` | 관리자 | 승인 → 지도에 공개 · 이미 처리됐으면 409 |
| POST | `/api/admin/listings/:id/reject` | 관리자 | `{reason}` 필수 → 등록자 마이페이지에 사유 표시 |

**기존 API 변경**
- `POST /api/listings` 응답에 `review_status` (`pending` / 관리자는 `approved`)
- `PUT /api/listings/:id` 응답에 `review_status` — 수정하면 다시 `pending`
- `GET /api/listings` : 승인된 매물만
- `GET /api/listings/:id` : 심사 전·반려 매물은 등록자·관리자만 (그 외 404), `review_status` 포함
- `GET /api/listings/mine` : `review_status`, `review_reason` 포함
- 승인 전 매물은 다른 사용자가 찜(404)·문의(400) 불가

## 인증 2단계: 사용자 인증 · 매물 인증 (준희)

| 배지 | 뜻 | 받는 방법 |
|---|---|---|
| 👤 사용자 인증 | 관리자가 서류로 확인한 사람 (그 사람의 모든 매물에 표시) | 마이페이지 → 사용자 인증 신청, **또는** 매물 인증을 한 번이라도 승인받음 |
| 🏠 매물 인증 | 그 매물의 등기부등본 등 소유 서류를 관리자가 확인 | 마이페이지 → 내가 등록한 매물 → 매물 인증 신청 |

- 목록(`GET /api/listings`) 정렬: 매물 인증 → 사용자 인증 → 미인증, 그 안에서 거리순/가격순
- 목록 인증 필터: `verified=user` (사용자 인증 이상) · `verified=listing` (매물 인증만), 비우면 전체
- 찜 목록(`GET /api/favorites`)에도 `owner_verified`, `listing_verified` (비교표용)
- 목록·상세·관리자 매물 심사 응답에 `owner_verified`(사용자 인증), `listing_verified`(매물 인증)
- `GET /api/listings/mine` 에 `listing_verify_status` (`none`·`pending`·`approved`·`rejected`·`expired`), `listing_verify_reason`
- 매물 **주소를 바꾸면** 매물 인증은 `expired` (서류가 맞지 않으므로). 사용자 인증 자격은 유지
- 매물 인증이 승인되면 그 사람은 사용자 인증으로 인정 → 심사 대기 중이던 매물도 함께 공개 (`listingsApproved`)
- DB: `schema-verify.sql` 의 `listing_verifications` 테이블 (`sudo update` 가 자동 실행)

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/api/listings/:id/verification` | 등록자 | multipart: `doc`(jpg·png·webp·pdf, 10MB), `docType`(등기부등본·건축물대장·기타), `note` → `201 {id, status:'pending'}` · 심사 중/이미 인증이면 409, 남의 매물 403 |
| GET | `/api/admin/listing-verifications?status=pending` | 관리자 | 매물 인증 신청 목록 (매물 제목·주소·가격, 등록자, `has_doc`) |
| GET | `/api/admin/listing-verifications/:id/doc` | 관리자 | 서류 파일 (심사 후엔 404) |
| POST | `/api/admin/listing-verifications/:id/approve` | 관리자 | 승인 → `{ok, status, listingsApproved}` · 서류 파일 삭제 |
| POST | `/api/admin/listing-verifications/:id/reject` | 관리자 | `{reason}` 필수 · 서류 파일 삭제 |

## 회원 탈퇴 (준희)

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| DELETE | `/api/me` | 로그인 | body `{ "confirm": true }` 필수 → `{ ok, deletedListings }` |

- **삭제:** 내가 등록한 매물(사진 파일, 그 매물의 채팅·찜·신고·심사·매물 인증 포함), 내 찜, 사용자·매물 인증 신청과 서류 파일, 관리자 지정
- **익명화:** `users` 행은 남기고 `provider='deleted'`, 닉네임 `탈퇴한 사용자`, 이메일 삭제 → 다른 매물에 보낸 채팅은 상대방 기록으로 남음
- 같은 카카오·구글 계정으로 다시 로그인하면 **새 회원**으로 시작
- 탈퇴한 계정의 로그인 토큰은 만료 전이라도 모든 API 에서 401 (`utils/accountStatus.js`, 1분 캐시)
- 채팅방 `other.deleted = true` 이면 메시지 전송 410, 화면은 입력창 대신 안내
- **마지막 관리자는 탈퇴 불가** (409)

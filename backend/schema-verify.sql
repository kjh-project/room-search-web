-- 집주인 인증 + 관리자 (준희)
-- 실행 순서: schema.sql → schema-ai.sql → schema-chat.sql → schema-verify.sql
-- 기존 테이블을 건드리지 않고 새 테이블만 추가한다 (ALTER 없음, MySQL/MariaDB 공통)
USE jachwi;

-- 관리자 계정 목록. 관리자 지정: INSERT INTO admins (user_id) VALUES (사용자 id);
CREATE TABLE IF NOT EXISTS admins (
  user_id    BIGINT PRIMARY KEY,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 집주인 인증 신청. 증빙 서류는 공개 폴더(uploads)가 아니라 private 폴더에 저장하고,
-- 관리자가 승인/반려하면 서류 파일은 바로 삭제한다 (doc_path = NULL) — 개인정보 최소 보관
CREATE TABLE IF NOT EXISTS landlord_verifications (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id       BIGINT NOT NULL,
  doc_path      VARCHAR(255),                    -- private/verifications 안의 파일 이름
  doc_type      VARCHAR(30),                     -- 등기부등본 | 재산세 고지서 | 임대사업자 등록증 | 기타
  note          VARCHAR(200),                    -- 신청자가 남긴 말
  status        VARCHAR(10) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  reject_reason VARCHAR(200),
  reviewed_by   BIGINT,
  reviewed_at   DATETIME,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id),
  INDEX idx_user (user_id, id),
  INDEX idx_status (status, id)
);

-- 매물 등록 심사 (준희): 새로 등록·수정한 매물은 pending 으로 시작하고 관리자가 승인해야 지도에 공개된다.
-- 이 표에 행이 없는 매물(심사 기능 이전에 등록된 매물)은 승인된 것으로 본다.
CREATE TABLE IF NOT EXISTS listing_reviews (
  listing_id    BIGINT PRIMARY KEY,
  status        VARCHAR(10) NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  reject_reason VARCHAR(200),
  reviewed_by   BIGINT,
  reviewed_at   DATETIME,
  submitted_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id),
  INDEX idx_status (status, submitted_at)
);

-- 매물 인증 (준희): 매물마다 등기부등본 등으로 '이 집의 주인'임을 증명 → 관리자 승인 시 그 매물에 '매물 인증' 배지.
-- 한 번이라도 승인받은 사용자는 '사용자 인증'으로도 인정한다. 주소를 바꾸면 증명이 맞지 않으니 expired 로 바뀐다.
-- 서류 파일은 private 폴더에 두고, 승인·반려하면 바로 삭제한다 (doc_path = NULL)
CREATE TABLE IF NOT EXISTS listing_verifications (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  listing_id    BIGINT NOT NULL,
  user_id       BIGINT NOT NULL,
  doc_path      VARCHAR(255),
  doc_type      VARCHAR(30),                     -- 등기부등본 | 건축물대장 | 기타
  note          VARCHAR(200),
  status        VARCHAR(10) NOT NULL DEFAULT 'pending', -- pending | approved | rejected | expired
  reject_reason VARCHAR(200),
  reviewed_by   BIGINT,
  reviewed_at   DATETIME,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id),
  INDEX idx_listing (listing_id, id),
  INDEX idx_user_status (user_id, status),
  INDEX idx_status (status, id)
);

USE jachwi;
-- SFR-014~016 세입자 ↔ 집주인 1:1 채팅 (담당 최준희)
-- 한 매물에 대해 세입자 1명당 채팅방 1개. 읽음 표시는 참여자별 "마지막으로 읽은 메시지 번호"로 관리한다.

CREATE TABLE IF NOT EXISTS chat_rooms (
  id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
  listing_id           BIGINT NOT NULL,
  tenant_id            BIGINT NOT NULL,              -- 문의한 사람(세입자)
  landlord_id          BIGINT NOT NULL,              -- 매물 등록자(집주인)
  tenant_last_read     BIGINT NOT NULL DEFAULT 0,    -- 세입자가 마지막으로 읽은 메시지 id
  landlord_last_read   BIGINT NOT NULL DEFAULT 0,
  last_message_at      DATETIME DEFAULT NULL,
  created_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_room (listing_id, tenant_id),
  INDEX idx_tenant (tenant_id, last_message_at),
  INDEX idx_landlord (landlord_id, last_message_at),
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES users(id),
  FOREIGN KEY (landlord_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  room_id    BIGINT NOT NULL,
  sender_id  BIGINT NOT NULL,
  body       VARCHAR(1000) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_room (room_id, id),
  FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id)
);

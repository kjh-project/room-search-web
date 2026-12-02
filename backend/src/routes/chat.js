/**
 * SFR-014~016 세입자 ↔ 집주인 1:1 채팅 — 담당 최준희
 * 실시간 연결(WebSocket) 대신 프론트가 3초마다 새 메시지를 묻는 폴링 방식. 모든 API 는 로그인 필요.
 *
 *   POST /api/chats                      { listingId }  → 채팅방 열기(없으면 생성) → room
 *   GET  /api/chats                                     → 내 채팅방 목록 (상대 닉네임, 마지막 메시지, 안 읽은 수)
 *   GET  /api/chats/unread                              → { count }  헤더 배지용 전체 안 읽은 수
 *   GET  /api/chats/:roomId                             → room (매물·상대 정보, 상대가 읽은 위치)
 *   GET  /api/chats/:roomId/messages?after=<id>         → [{id, sender_id, body, created_at}]  after 보다 새 메시지만
 *   POST /api/chats/:roomId/messages     { body }       → 보낸 message
 *   POST /api/chats/:roomId/read         { lastId }     → { ok }  여기까지 읽음 처리
 *
 * 보안: 채팅방 참여자(세입자·집주인)만 접근 가능(403), 본문 1~1000자, 사용자당 분당 30개 전송 제한.
 */
const express = require('express');
const db = require('../db');
const auth = require('../middleware/auth');
const { REPORT_HIDE_THRESHOLD, reviewStatus } = require('../utils/verify');

const router = express.Router();
router.use(auth);

const MAX_BODY = 1000;
const PAGE = 50;

// ---- 사용자별 전송 제한: 분당 30개 ----
const sent = new Map();
function rateLimited(userId) {
  const now = Date.now();
  const arr = (sent.get(userId) || []).filter((t) => now - t < 60000);
  if (arr.length >= 30) return true;
  arr.push(now);
  sent.set(userId, arr);
  return false;
}

const toId = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** 채팅방을 읽고, 내가 참여자인지 확인. 아니면 응답을 보내고 null */
async function loadRoom(req, res) {
  const roomId = toId(req.params.roomId);
  if (!roomId) { res.status(400).json({ error: '잘못된 채팅방 번호입니다.' }); return null; }
  const [rows] = await db.query(
    `SELECT r.*, l.title AS listing_title, l.deposit, l.rent, l.room_type, l.report_count,
            t.nickname AS tenant_nickname, d.nickname AS landlord_nickname,
            t.provider AS tenant_provider, d.provider AS landlord_provider
       FROM chat_rooms r
       JOIN listings l ON l.id = r.listing_id
       JOIN users t ON t.id = r.tenant_id
       JOIN users d ON d.id = r.landlord_id
      WHERE r.id = ?`, [roomId]);
  const room = rows[0];
  if (!room) { res.status(404).json({ error: '채팅방을 찾을 수 없습니다.' }); return null; }
  if (room.tenant_id !== req.user.id && room.landlord_id !== req.user.id) {
    res.status(403).json({ error: '이 채팅방에 참여하고 있지 않습니다.' });
    return null;
  }
  return room;
}

/** 내 입장에서 본 채팅방 정보 */
function view(room, me) {
  const iAmTenant = room.tenant_id === me;
  return {
    id: room.id,
    listing: {
      id: room.listing_id, title: room.listing_title, deposit: room.deposit, rent: room.rent, room_type: room.room_type,
      hidden: room.report_count >= REPORT_HIDE_THRESHOLD, // 신고 누적 숨김 매물 → 채팅 화면에서 경고
    },
    role: iAmTenant ? 'tenant' : 'landlord',
    other: {
      id: iAmTenant ? room.landlord_id : room.tenant_id,
      nickname: (iAmTenant ? room.landlord_nickname : room.tenant_nickname) || '알 수 없음',
      role: iAmTenant ? 'landlord' : 'tenant',
      deleted: (iAmTenant ? room.landlord_provider : room.tenant_provider) === 'deleted', // 상대가 탈퇴함
    },
    myLastRead: iAmTenant ? room.tenant_last_read : room.landlord_last_read,
    otherLastRead: iAmTenant ? room.landlord_last_read : room.tenant_last_read, // 내 메시지 "읽음" 표시용
  };
}

// ---- SFR-014 채팅방 열기 ----
router.post('/', async (req, res) => {
  try {
    const listingId = toId(req.body && req.body.listingId);
    if (!listingId) return res.status(400).json({ error: '매물 번호가 필요합니다.' });
    const [ls] = await db.query('SELECT id, owner_id FROM listings WHERE id = ?', [listingId]);
    if (!ls.length) return res.status(404).json({ error: '매물을 찾을 수 없습니다.' });
    if (ls[0].owner_id === req.user.id) return res.status(400).json({ error: '본인 매물에는 문의할 수 없습니다.' });
    if ((await reviewStatus(listingId)) !== 'approved') return res.status(400).json({ error: '아직 공개되지 않은 매물에는 문의할 수 없습니다.' });

    await db.query(
      'INSERT IGNORE INTO chat_rooms (listing_id, tenant_id, landlord_id) VALUES (?, ?, ?)',
      [listingId, req.user.id, ls[0].owner_id]);
    const [r] = await db.query('SELECT id FROM chat_rooms WHERE listing_id = ? AND tenant_id = ?', [listingId, req.user.id]);
    req.params.roomId = r[0].id;
    const room = await loadRoom(req, res);
    if (room) res.json(view(room, req.user.id));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '채팅방을 여는 중 오류가 발생했습니다.' });
  }
});

// ---- SFR-014 내 채팅방 목록 ----
router.get('/', async (req, res) => {
  try {
    const me = req.user.id;
    const [rows] = await db.query(
      `SELECT r.*, l.title AS listing_title, l.deposit, l.rent, l.room_type, l.report_count,
              t.nickname AS tenant_nickname, d.nickname AS landlord_nickname,
              (SELECT body FROM chat_messages m WHERE m.room_id = r.id ORDER BY m.id DESC LIMIT 1) AS last_body,
              (SELECT COUNT(*) FROM chat_messages m
                 WHERE m.room_id = r.id AND m.sender_id <> ?
                   AND m.id > IF(r.tenant_id = ?, r.tenant_last_read, r.landlord_last_read)) AS unread
         FROM chat_rooms r
         JOIN listings l ON l.id = r.listing_id
         JOIN users t ON t.id = r.tenant_id
         JOIN users d ON d.id = r.landlord_id
        WHERE r.tenant_id = ? OR r.landlord_id = ?
        ORDER BY COALESCE(r.last_message_at, r.created_at) DESC`,
      [me, me, me, me]);
    res.json(rows.map((r) => ({
      ...view(r, me),
      lastMessage: r.last_body,
      lastMessageAt: r.last_message_at,
      unread: Number(r.unread),
    })));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '채팅 목록을 불러오는 중 오류가 발생했습니다.' });
  }
});

// ---- SFR-016 전체 안 읽은 수 (헤더 배지) ----
router.get('/unread', async (req, res) => {
  try {
    const me = req.user.id;
    const [rows] = await db.query(
      `SELECT COUNT(*) AS c
         FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
        WHERE (r.tenant_id = ? OR r.landlord_id = ?) AND m.sender_id <> ?
          AND m.id > IF(r.tenant_id = ?, r.tenant_last_read, r.landlord_last_read)`,
      [me, me, me, me]);
    res.json({ count: Number(rows[0].c) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '안 읽은 메시지 수를 불러오지 못했습니다.' });
  }
});

router.get('/:roomId', async (req, res) => {
  try {
    const room = await loadRoom(req, res);
    if (room) res.json(view(room, req.user.id));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '채팅방을 불러오는 중 오류가 발생했습니다.' });
  }
});

// ---- SFR-015 메시지 조회 (폴링) ----
router.get('/:roomId/messages', async (req, res) => {
  try {
    const room = await loadRoom(req, res);
    if (!room) return;
    const after = Number(req.query.after) || 0;
    let rows;
    if (after > 0) {
      [rows] = await db.query(
        'SELECT id, sender_id, body, created_at FROM chat_messages WHERE room_id = ? AND id > ? ORDER BY id ASC LIMIT 100',
        [room.id, after]);
    } else {
      // 처음 열 때는 최근 50개
      [rows] = await db.query(
        'SELECT id, sender_id, body, created_at FROM chat_messages WHERE room_id = ? ORDER BY id DESC LIMIT ?',
        [room.id, PAGE]);
      rows.reverse();
    }
    const v = view(room, req.user.id);
    res.json({ messages: rows, otherLastRead: v.otherLastRead });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '메시지를 불러오는 중 오류가 발생했습니다.' });
  }
});

// ---- SFR-015 메시지 보내기 ----
router.post('/:roomId/messages', async (req, res) => {
  try {
    const room = await loadRoom(req, res);
    if (!room) return;
    const body = typeof (req.body && req.body.body) === 'string' ? req.body.body.trim() : '';
    if (!body) return res.status(400).json({ error: '메시지를 입력해 주세요.' });
    if (body.length > MAX_BODY) return res.status(400).json({ error: `메시지는 ${MAX_BODY}자 이하로 보내 주세요.` });
    const other = room.tenant_id === req.user.id ? room.landlord_provider : room.tenant_provider;
    if (other === 'deleted') return res.status(410).json({ error: '상대방이 탈퇴해서 메시지를 보낼 수 없어요.' });
    if (rateLimited(req.user.id)) return res.status(429).json({ error: '메시지를 너무 빨리 보내고 있어요. 잠시 후 다시 시도해 주세요.' });

    const [r] = await db.query('INSERT INTO chat_messages (room_id, sender_id, body) VALUES (?, ?, ?)', [room.id, req.user.id, body]);
    const col = room.tenant_id === req.user.id ? 'tenant_last_read' : 'landlord_last_read';
    // 내가 보낸 메시지는 내가 읽은 것으로 처리
    await db.query(`UPDATE chat_rooms SET last_message_at = NOW(), ${col} = GREATEST(${col}, ?) WHERE id = ?`, [r.insertId, room.id]);
    const [m] = await db.query('SELECT id, sender_id, body, created_at FROM chat_messages WHERE id = ?', [r.insertId]);
    res.status(201).json(m[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '메시지를 보내는 중 오류가 발생했습니다.' });
  }
});

// ---- SFR-016 읽음 처리 ----
router.post('/:roomId/read', async (req, res) => {
  try {
    const room = await loadRoom(req, res);
    if (!room) return;
    const lastId = toId(req.body && req.body.lastId);
    if (!lastId) return res.status(400).json({ error: 'lastId 가 필요합니다.' });
    const col = room.tenant_id === req.user.id ? 'tenant_last_read' : 'landlord_last_read';
    // 이 방에 실제로 있는 메시지 번호까지만 (임의의 큰 수로 앞당기지 못하게)
    await db.query(
      `UPDATE chat_rooms SET ${col} = GREATEST(${col}, LEAST(?, (SELECT COALESCE(MAX(id), 0) FROM chat_messages WHERE room_id = ?)))
        WHERE id = ?`, [lastId, room.id, room.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '읽음 처리 중 오류가 발생했습니다.' });
  }
});

module.exports = router;

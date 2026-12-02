/**
 * 탈퇴한 계정 확인 (준희)
 * 탈퇴해도 이미 발급된 로그인 토큰(JWT)은 만료 전까지 유효하므로, 요청마다 탈퇴 여부를 확인한다.
 * 매 요청 DB 조회를 줄이려고 결과를 1분간 기억한다. 탈퇴 즉시 markDeleted 로 반영.
 */
const db = require('../db');

const TTL = 60 * 1000;
const cache = new Map(); // userId → { deleted, at }

async function isDeletedUser(id) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.deleted;
  const [rows] = await db.query('SELECT provider FROM users WHERE id = ?', [id]);
  const deleted = !rows.length || rows[0].provider === 'deleted';
  cache.set(id, { deleted, at: Date.now() });
  if (cache.size > 5000) cache.clear(); // 메모리 보호
  return deleted;
}

const markDeleted = (id) => cache.set(id, { deleted: true, at: Date.now() });

module.exports = { isDeletedUser, markDeleted };

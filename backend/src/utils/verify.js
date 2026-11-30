// 집주인 인증·관리자·신고 숨김 공통 함수 (준희)
const db = require('../db');

// 신고가 이 수 이상 쌓인 매물은 목록·상세에서 숨긴다 (관리자가 복구 가능)
const REPORT_HIDE_THRESHOLD = 3;

// SELECT 절에 넣는 "매물 주인이 인증 집주인인가" 서브쿼리. listings 별칭을 받는다.
const ownerVerifiedSql = (alias = 'listings') =>
  `EXISTS (SELECT 1 FROM landlord_verifications v
           WHERE v.user_id = ${alias}.owner_id AND v.status = 'approved') AS owner_verified`;

async function isAdmin(userId) {
  if (!userId) return false;
  const [rows] = await db.query('SELECT 1 FROM admins WHERE user_id = ?', [userId]);
  return rows.length > 0;
}

async function isVerified(userId) {
  const [rows] = await db.query(
    "SELECT 1 FROM landlord_verifications WHERE user_id = ? AND status = 'approved' LIMIT 1", [userId]);
  return rows.length > 0;
}

module.exports = { REPORT_HIDE_THRESHOLD, ownerVerifiedSql, isAdmin, isVerified };

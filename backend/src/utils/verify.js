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

// ---- 매물 등록 심사 ----
// WHERE 절용: 승인된(또는 심사 기능 이전의) 매물만
const approvedSql = (alias = 'listings') =>
  `NOT EXISTS (SELECT 1 FROM listing_reviews lr WHERE lr.listing_id = ${alias}.id AND lr.status <> 'approved')`;

// SELECT 절용: 심사 상태와 반려 사유 (행이 없으면 NULL → 승인으로 취급)
const reviewColsSql = (alias = 'listings') =>
  `(SELECT lr.status FROM listing_reviews lr WHERE lr.listing_id = ${alias}.id) AS review_status,
   (SELECT lr.reject_reason FROM listing_reviews lr WHERE lr.listing_id = ${alias}.id) AS review_reason`;

async function reviewStatus(listingId) {
  const [rows] = await db.query('SELECT status FROM listing_reviews WHERE listing_id = ?', [listingId]);
  return rows.length ? rows[0].status : 'approved';
}

/** 등록·수정 후 심사 요청. 관리자가 올린 매물은 바로 승인. 반환: 'pending' | 'approved' */
// 관리자·인증 집주인 매물은 바로 공개, 미인증 집주인 매물은 관리자 심사 대기
async function submitForReview(listingId, userId) {
  const admin = await isAdmin(userId);
  const status = admin || (await isVerified(userId)) ? 'approved' : 'pending';
  await db.query(
    `INSERT INTO listing_reviews (listing_id, status, reviewed_by, reviewed_at, submitted_at)
     VALUES (?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE status = VALUES(status), reject_reason = NULL,
       reviewed_by = VALUES(reviewed_by), reviewed_at = VALUES(reviewed_at), submitted_at = NOW()`,
    [listingId, status, admin ? userId : null, admin ? new Date() : null]);
  return status;
}

module.exports = {
  REPORT_HIDE_THRESHOLD, ownerVerifiedSql, isAdmin, isVerified,
  approvedSql, reviewColsSql, reviewStatus, submitForReview,
};

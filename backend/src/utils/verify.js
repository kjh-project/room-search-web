// 집주인 인증·관리자·신고 숨김 공통 함수 (준희)
const db = require('../db');

// 신고가 이 수 이상 쌓인 매물은 목록·상세에서 숨긴다 (관리자가 복구 가능)
const REPORT_HIDE_THRESHOLD = 3;

// ---- 인증 2단계 ----
// 사용자 인증: 사용자 인증 신청이 승인됐거나, 매물 인증을 한 번이라도 승인받은 사람
// 매물 인증: 그 매물의 등기부등본 등이 승인된 매물 (주소를 바꾸면 expired)
const userVerifiedCond = (userCol) =>
  `(EXISTS (SELECT 1 FROM landlord_verifications v WHERE v.user_id = ${userCol} AND v.status = 'approved')
    OR EXISTS (SELECT 1 FROM listing_verifications lv WHERE lv.user_id = ${userCol} AND lv.status IN ('approved', 'expired')))`;

// SELECT 절용: 매물 주인이 사용자 인증을 받았는가 + 이 매물이 매물 인증을 받았는가
const ownerVerifiedSql = (alias = 'listings') =>
  `${userVerifiedCond(`${alias}.owner_id`)} AS owner_verified,
   EXISTS (SELECT 1 FROM listing_verifications lv2
           WHERE lv2.listing_id = ${alias}.id AND lv2.status = 'approved') AS listing_verified`;

// SELECT 절용 (내 매물): 가장 최근 매물 인증 신청 상태·반려 사유
const listingVerifyColsSql = (alias = 'listings') =>
  `(SELECT lv.status FROM listing_verifications lv WHERE lv.listing_id = ${alias}.id ORDER BY lv.id DESC LIMIT 1) AS listing_verify_status,
   (SELECT lv.reject_reason FROM listing_verifications lv WHERE lv.listing_id = ${alias}.id ORDER BY lv.id DESC LIMIT 1) AS listing_verify_reason`;

async function isAdmin(userId) {
  if (!userId) return false;
  const [rows] = await db.query('SELECT 1 FROM admins WHERE user_id = ?', [userId]);
  return rows.length > 0;
}

async function isVerified(userId) {
  if (!userId) return false;
  const [rows] = await db.query(`SELECT ${userVerifiedCond('?')} AS ok`, [userId, userId]);
  return !!rows[0].ok;
}

/** 주소가 바뀐 매물은 매물 인증을 만료 (사용자 인증 자격은 유지) */
async function expireListingVerification(listingId) {
  await db.query("UPDATE listing_verifications SET status = 'expired' WHERE listing_id = ? AND status = 'approved'", [listingId]);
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
  REPORT_HIDE_THRESHOLD, ownerVerifiedSql, listingVerifyColsSql, isAdmin, isVerified, expireListingVerification,
  approvedSql, reviewColsSql, reviewStatus, submitForReview,
};

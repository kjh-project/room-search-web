/**
 * 집주인 인증 + 관리자 (준희)  — app.js 에서 app.use('/api', ...) 로 연결
 *
 * [집주인]
 *   POST /api/verifications          (multipart: doc 파일, docType, note) 인증 신청
 *   GET  /api/verifications/me       → { status: none|pending|approved|rejected, rejectReason, createdAt }
 * [관리자] (admins 테이블에 있는 사용자만)
 *   GET  /api/admin/verifications?status=pending|approved|rejected
 *   GET  /api/admin/verifications/:id/doc      증빙 서류 파일 (관리자만 볼 수 있음)
 *   POST /api/admin/verifications/:id/approve
 *   POST /api/admin/verifications/:id/reject   { reason }
 *   GET  /api/admin/listings?status=pending     매물 등록 심사 목록 (pending|approved|rejected)
 *   POST /api/admin/listings/:id/approve        매물 승인 → 지도에 공개
 *   POST /api/admin/listings/:id/reject         { reason } 매물 반려 (등록자가 수정하면 다시 심사)
 *   GET  /api/admin/reported                    신고된 매물 목록 (3건 이상은 hidden: true)
 *   POST /api/admin/listings/:id/restore        신고 기록 초기화 → 다시 노출
 *   DELETE /api/admin/listings/:id              허위 매물 삭제
 *
 * [매물 인증] 매물마다 등기부등본 등으로 소유 증명 → 그 매물에 '매물 인증', 사람에겐 '사용자 인증'
 *   POST /api/listings/:id/verification         (등록자만, multipart: doc, docType, note)
 *   GET  /api/admin/listing-verifications?status=pending|approved|rejected
 *   GET  /api/admin/listing-verifications/:id/doc
 *   POST /api/admin/listing-verifications/:id/approve
 *   POST /api/admin/listing-verifications/:id/reject   { reason }
 *
 * [관리자 요약]
 *   GET  /api/admin/stats   회원 수·공개 매물·심사/인증 대기·신고 숨김 건수 (관리자 첫 화면 카드)
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('../db');
const auth = require('../middleware/auth');
const { removeUploadedFile } = require('../utils/files');
const { REPORT_HIDE_THRESHOLD, isAdmin, ownerVerifiedSql, approvedSql } = require('../utils/verify');
const LISTING_DOC_KINDS = ['등기부등본', '건축물대장', '기타'];

const router = express.Router();
// async 핸들러 오류를 에러 처리기로 넘김 (Express 4 는 자동으로 안 잡아 줌 → 서버가 죽는 것 방지)
const a = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- 증빙 서류 저장: 공개 폴더(uploads)가 아닌 private 폴더 ----
const DOC_DIR = path.join(__dirname, '../../private/verifications');
fs.mkdirSync(DOC_DIR, { recursive: true });
const DOC_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };
const DOC_KINDS = ['등기부등본', '재산세 고지서', '임대사업자 등록증', '기타'];
const upload = multer({
  storage: multer.diskStorage({
    destination: DOC_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + DOC_TYPES[file.mimetype]),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    DOC_TYPES[file.mimetype] ? cb(null, true) : cb(new Error('jpg/png/webp/pdf 파일만 올릴 수 있습니다.')),
});

const docFile = (name) => (name ? path.join(DOC_DIR, path.basename(name)) : null); // 폴더 밖 경로 방지
const removeDoc = (name) => {
  const f = docFile(name);
  if (f) fs.promises.unlink(f).catch((e) => e.code !== 'ENOENT' && console.error('서류 삭제 실패:', e.message));
};

// ---- 집주인: 인증 신청 ----
router.post('/verifications', auth, upload.single('doc'), a(async (req, res) => {
  const file = req.file;
  const fail = (status, error) => { if (file) removeDoc(file.filename); res.status(status).json({ error }); };
  if (!file) return fail(400, '증빙 서류 파일을 올려주세요.');
  const docType = DOC_KINDS.includes(req.body.docType) ? req.body.docType : '기타';
  const note = String(req.body.note || '').trim().slice(0, 200) || null;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    // 같은 사용자가 동시에 두 번 신청하지 못하게 사용자 행을 잠근다
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    const [last] = await conn.query(
      'SELECT status FROM landlord_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
    const st = last[0] && last[0].status;
    if (st === 'pending') { await conn.rollback(); return fail(409, '이미 심사 중인 신청이 있습니다.'); }
    if (st === 'approved') { await conn.rollback(); return fail(409, '이미 인증된 집주인입니다.'); }
    const [r] = await conn.query(
      'INSERT INTO landlord_verifications (user_id, doc_path, doc_type, note) VALUES (?,?,?,?)',
      [req.user.id, file.filename, docType, note]);
    await conn.commit();
    res.status(201).json({ id: r.insertId, status: 'pending' });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    fail(500, '인증 신청 중 오류가 발생했습니다.');
  } finally {
    conn.release();
  }
}));

// ---- 집주인: 내 인증 상태 ----
router.get('/verifications/me', auth, a(async (req, res) => {
  const [rows] = await db.query(
    `SELECT status, doc_type, reject_reason, created_at, reviewed_at FROM landlord_verifications
     WHERE user_id = ? ORDER BY id DESC LIMIT 1`, [req.user.id]);
  if (!rows.length) return res.json({ status: 'none' });
  const r = rows[0];
  res.json({ status: r.status, docType: r.doc_type, rejectReason: r.reject_reason, createdAt: r.created_at, reviewedAt: r.reviewed_at });
}));

// ---- 관리자 확인 ----
async function adminOnly(req, res, next) {
  try {
    if (await isAdmin(req.user.id)) return next();
    res.status(403).json({ error: '관리자만 사용할 수 있습니다.' });
  } catch (e) {
    next(e);
  }
}
const admin = [auth, adminOnly];

router.get('/admin/verifications', admin, a(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const [rows] = await db.query(
    `SELECT v.id, v.user_id, u.nickname, u.provider, v.doc_type, v.note, v.status, v.reject_reason,
            v.doc_path IS NOT NULL AS has_doc, v.created_at, v.reviewed_at,
            (SELECT COUNT(*) FROM listings l WHERE l.owner_id = v.user_id) AS listing_count
     FROM landlord_verifications v JOIN users u ON u.id = v.user_id
     WHERE v.status = ? ORDER BY v.id ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 100`, [status]);
  res.json(rows.map((r) => ({ ...r, has_doc: !!r.has_doc })));
}));

router.get('/admin/verifications/:id/doc', admin, a(async (req, res) => {
  const [rows] = await db.query('SELECT doc_path FROM landlord_verifications WHERE id = ?', [req.params.id]);
  const f = rows[0] && docFile(rows[0].doc_path);
  if (!f || !fs.existsSync(f)) return res.status(404).json({ error: '서류가 없거나 이미 삭제되었습니다.' });
  res.set('Cache-Control', 'no-store');
  res.sendFile(f);
}));

// 심사 공통: pending 인 신청만 처리, 처리 후 서류 파일 삭제
async function review(req, res, status, reason) {
  const [rows] = await db.query('SELECT doc_path FROM landlord_verifications WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: '신청을 찾을 수 없습니다.' });
  const [r] = await db.query(
    `UPDATE landlord_verifications
     SET status = ?, reject_reason = ?, reviewed_by = ?, reviewed_at = NOW(), doc_path = NULL
     WHERE id = ? AND status = 'pending'`,
    [status, reason, req.user.id, req.params.id]);
  if (!r.affectedRows) return res.status(409).json({ error: '이미 처리된 신청입니다.' });
  removeDoc(rows[0].doc_path);
  let listingsApproved = 0;
  if (status === 'approved') {
    const [[v]] = await db.query('SELECT user_id FROM landlord_verifications WHERE id = ?', [req.params.id]);
    listingsApproved = await publishPendingOf(v.user_id, req.user.id);
  }
  res.json({ ok: true, status, listingsApproved });
}

/** 사용자 인증이 된 사람의 '심사 대기' 매물은 함께 공개 (반려된 매물은 그대로). 공개된 개수 반환 */
async function publishPendingOf(ownerId, adminId) {
  const [u] = await db.query(
    `UPDATE listing_reviews lr JOIN listings l ON l.id = lr.listing_id
     SET lr.status = 'approved', lr.reviewed_by = ?, lr.reviewed_at = NOW()
     WHERE l.owner_id = ? AND lr.status = 'pending'`, [adminId, ownerId]);
  return u.affectedRows;
}

router.post('/admin/verifications/:id/approve', admin, (req, res, next) =>
  review(req, res, 'approved', null).catch(next));

router.post('/admin/verifications/:id/reject', admin, (req, res, next) => {
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 200);
  if (!reason) return res.status(400).json({ error: '반려 사유를 입력해주세요.' });
  review(req, res, 'rejected', reason).catch(next);
});

// ---- 관리자: 매물 등록 심사 ----
// ---- 관리자: 첫 화면 요약 숫자 ----
router.get('/admin/stats', admin, a(async (req, res) => {
  const [[s]] = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE provider NOT IN ('demo', 'deleted')) AS users,
       (SELECT COUNT(*) FROM users WHERE provider NOT IN ('demo', 'deleted') AND created_at >= CURDATE()) AS users_today,
       (SELECT COUNT(*) FROM listings l WHERE l.report_count < ? AND ${approvedSql('l')}) AS public_listings,
       (SELECT COUNT(*) FROM listing_reviews WHERE status = 'pending') AS pending_reviews,
       (SELECT COUNT(*) FROM listing_verifications WHERE status = 'pending') AS pending_listing_verifications,
       (SELECT COUNT(*) FROM landlord_verifications WHERE status = 'pending') AS pending_user_verifications,
       (SELECT COUNT(*) FROM listings WHERE report_count >= ?) AS hidden_listings`,
    [REPORT_HIDE_THRESHOLD, REPORT_HIDE_THRESHOLD]);
  res.json(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v)])));
}));

router.get('/admin/listings', admin, a(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const [rows] = await db.query(
    `SELECT l.id, l.title, l.address, l.deposit, l.rent, l.area, l.room_type, l.description, l.image_path,
            l.owner_id, u.nickname AS owner_nickname, ${ownerVerifiedSql('l')},
            r.status, r.reject_reason, r.submitted_at, r.reviewed_at,
            (SELECT ROUND(SUM(p.avg_rent * p.sample_count) / SUM(p.sample_count), 1) FROM price_cache p
             WHERE p.lawd_cd = l.lawd_cd
               AND p.deal_ym >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 12 MONTH), '%Y%m')) AS area_avg_rent
     FROM listing_reviews r
     JOIN listings l ON l.id = r.listing_id
     JOIN users u ON u.id = l.owner_id
     WHERE r.status = ?
     ORDER BY r.submitted_at ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 100`, [status]);
  res.json(rows.map((r) => ({ ...r, owner_verified: !!r.owner_verified, listing_verified: !!r.listing_verified })));
}));

async function reviewListing(req, res, status, reason) {
  const [r] = await db.query(
    `UPDATE listing_reviews SET status = ?, reject_reason = ?, reviewed_by = ?, reviewed_at = NOW()
     WHERE listing_id = ? AND status = 'pending'`,
    [status, reason, req.user.id, req.params.id]);
  if (r.affectedRows) return res.json({ ok: true, status });
  const [rows] = await db.query('SELECT status FROM listing_reviews WHERE listing_id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: '심사 대기 중인 매물이 아닙니다.' });
  res.status(409).json({ error: '이미 처리된 매물입니다.' });
}

router.post('/admin/listings/:id/approve', admin, (req, res, next) =>
  reviewListing(req, res, 'approved', null).catch(next));

router.post('/admin/listings/:id/reject', admin, (req, res, next) => {
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 200);
  if (!reason) return res.status(400).json({ error: '반려 사유를 입력해주세요.' });
  reviewListing(req, res, 'rejected', reason).catch(next);
});

// ---- 매물 인증: 등록자가 매물별 소유 증명 서류 제출 ----
router.post('/listings/:id/verification', auth, upload.single('doc'), a(async (req, res) => {
  const file = req.file;
  const fail = (code, error) => { if (file) removeDoc(file.filename); res.status(code).json({ error }); };
  if (!file) return fail(400, '증빙 서류 파일을 올려주세요.');
  const [ls] = await db.query('SELECT id, owner_id FROM listings WHERE id = ?', [req.params.id]);
  if (!ls.length) return fail(404, '매물을 찾을 수 없습니다.');
  if (ls[0].owner_id !== req.user.id) return fail(403, '본인이 등록한 매물만 인증을 신청할 수 있습니다.');
  const docType = LISTING_DOC_KINDS.includes(req.body.docType) ? req.body.docType : '기타';
  const note = String(req.body.note || '').trim().slice(0, 200) || null;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM listings WHERE id = ? FOR UPDATE', [ls[0].id]); // 동시 신청 방지
    const [last] = await conn.query(
      'SELECT status FROM listing_verifications WHERE listing_id = ? ORDER BY id DESC LIMIT 1', [ls[0].id]);
    const st = last[0] && last[0].status;
    if (st === 'pending') { await conn.rollback(); return fail(409, '이미 심사 중인 매물 인증 신청이 있습니다.'); }
    if (st === 'approved') { await conn.rollback(); return fail(409, '이미 인증된 매물입니다.'); }
    const [r] = await conn.query(
      'INSERT INTO listing_verifications (listing_id, user_id, doc_path, doc_type, note) VALUES (?,?,?,?,?)',
      [ls[0].id, req.user.id, file.filename, docType, note]);
    await conn.commit();
    res.status(201).json({ id: r.insertId, status: 'pending' });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    fail(500, '매물 인증 신청 중 오류가 발생했습니다.');
  } finally {
    conn.release();
  }
}));

// ---- 관리자: 매물 인증 심사 ----
router.get('/admin/listing-verifications', admin, a(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const [rows] = await db.query(
    `SELECT lv.id, lv.listing_id, lv.user_id, u.nickname, u.provider, lv.doc_type, lv.note, lv.status, lv.reject_reason,
            lv.doc_path IS NOT NULL AS has_doc, lv.created_at, lv.reviewed_at,
            l.title, l.address, l.deposit, l.rent, l.room_type
     FROM listing_verifications lv JOIN users u ON u.id = lv.user_id JOIN listings l ON l.id = lv.listing_id
     WHERE lv.status = ? ORDER BY lv.id ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 100`, [status]);
  res.json(rows.map((r) => ({ ...r, has_doc: !!r.has_doc })));
}));

router.get('/admin/listing-verifications/:id/doc', admin, a(async (req, res) => {
  const [rows] = await db.query('SELECT doc_path FROM listing_verifications WHERE id = ?', [req.params.id]);
  const f = rows[0] && docFile(rows[0].doc_path);
  if (!f || !fs.existsSync(f)) return res.status(404).json({ error: '서류가 없거나 이미 삭제되었습니다.' });
  res.set('Cache-Control', 'no-store');
  res.sendFile(f);
}));

async function reviewListingVerification(req, res, status, reason) {
  const [rows] = await db.query('SELECT doc_path, listing_id, user_id FROM listing_verifications WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: '신청을 찾을 수 없습니다.' });
  const [r] = await db.query(
    `UPDATE listing_verifications
     SET status = ?, reject_reason = ?, reviewed_by = ?, reviewed_at = NOW(), doc_path = NULL
     WHERE id = ? AND status = 'pending'`,
    [status, reason, req.user.id, req.params.id]);
  if (!r.affectedRows) return res.status(409).json({ error: '이미 처리된 신청입니다.' });
  removeDoc(rows[0].doc_path);
  // 매물 인증이 승인되면 그 사람은 사용자 인증도 된 것 → 심사 대기 매물(이 매물 포함) 함께 공개
  const listingsApproved = status === 'approved' ? await publishPendingOf(rows[0].user_id, req.user.id) : 0;
  res.json({ ok: true, status, listingsApproved });
}

router.post('/admin/listing-verifications/:id/approve', admin, (req, res, next) =>
  reviewListingVerification(req, res, 'approved', null).catch(next));

router.post('/admin/listing-verifications/:id/reject', admin, (req, res, next) => {
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 200);
  if (!reason) return res.status(400).json({ error: '반려 사유를 입력해주세요.' });
  reviewListingVerification(req, res, 'rejected', reason).catch(next);
});

// ---- 관리자: 신고된 매물 ----
router.get('/admin/reported', admin, a(async (req, res) => {
  const [rows] = await db.query(
    `SELECT l.id, l.title, l.address, l.deposit, l.rent, l.room_type, l.owner_id, u.nickname AS owner_nickname,
            l.report_count, l.created_at,
            (SELECT GROUP_CONCAT(r.reason ORDER BY r.id DESC SEPARATOR '\n') FROM listing_reports r
             WHERE r.listing_id = l.id AND r.reason IS NOT NULL) AS reasons
     FROM listings l JOIN users u ON u.id = l.owner_id
     WHERE l.report_count > 0 ORDER BY l.report_count DESC, l.id DESC LIMIT 100`);
  res.json(rows.map((r) => ({
    ...r,
    hidden: r.report_count >= REPORT_HIDE_THRESHOLD,
    reasons: r.reasons ? r.reasons.split('\n').slice(0, 5) : [],
  })));
}));

router.post('/admin/listings/:id/restore', admin, a(async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('UPDATE listings SET report_count = 0 WHERE id = ?', [req.params.id]);
    if (!r.affectedRows) { await conn.rollback(); return res.status(404).json({ error: '매물을 찾을 수 없습니다.' }); }
    await conn.query('DELETE FROM listing_reports WHERE listing_id = ?', [req.params.id]);
    await conn.commit();
    res.json({ ok: true });
  } catch (e) {
    await conn.rollback();
    console.error(e);
    res.status(500).json({ error: '복구 중 오류가 발생했습니다.' });
  } finally {
    conn.release();
  }
}));

router.delete('/admin/listings/:id', admin, a(async (req, res) => {
  const [rows] = await db.query('SELECT image_path FROM listings WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: '매물을 찾을 수 없습니다.' });
  await db.query('DELETE FROM listings WHERE id = ?', [req.params.id]); // 찜·신고·채팅·AI 캐시는 CASCADE
  await removeUploadedFile(rows[0].image_path);
  res.json({ ok: true });
}));

module.exports = router;

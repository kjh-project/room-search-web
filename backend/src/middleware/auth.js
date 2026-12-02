const jwt = require('jsonwebtoken');
const { isDeletedUser } = require('../utils/accountStatus');

// SFR-001(준희)이 발급한 JWT 검증. 페이로드에 { id } 가 있다고 가정
module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: '로그인이 필요합니다.' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (e) {
    return res.status(401).json({ error: '유효하지 않거나 만료된 토큰입니다.' });
  }
  try {
    // 탈퇴한 계정의 토큰은 만료 전이라도 막는다 (준희)
    if (await isDeletedUser(payload.id)) return res.status(401).json({ error: '탈퇴한 계정입니다.' });
  } catch (e) {
    return next(e);
  }
  req.user = { id: payload.id };
  next();
};

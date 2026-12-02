const jwt = require('jsonwebtoken');
const { isDeletedUser } = require('../utils/accountStatus');

// 로그인은 선택. 토큰이 있고 유효하면 req.user 를 채우고, 없거나 틀려도 그냥 통과
module.exports = async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    try {
      const id = jwt.verify(token, process.env.JWT_SECRET).id;
      if (!(await isDeletedUser(id))) req.user = { id }; // 탈퇴한 계정은 비로그인처럼
    } catch (e) { /* 비로그인처럼 처리 */ }
  }
  next();
};

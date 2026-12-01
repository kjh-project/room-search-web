require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/listings', require('./routes/listings'));
app.use('/api', require('./routes/auth'));            // SFR-001 POST /api/auth/:provider, GET /api/me
app.use('/api/favorites', require('./routes/favorites')); // SFR-001 마이페이지 찜
app.use('/api/prices', require('./routes/prices'));   // SFR-005 그래프용 price_cache 조회
app.use('/api/places', require('./routes/places'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/chats', require('./routes/chat'));       // SFR-014~016 세입자↔집주인 채팅 (준희)
app.use('/api', require('./routes/verify'));           // 집주인 인증 + 관리자 (준희)

// 에러 처리 (multer 용량/형식 오류 포함)
app.use((err, req, res, next) => {
  if (!err) return next();
  // 업로드 오류(용량·형식), 잘못된 JSON 등 요청 쪽 문제는 400
  if (err instanceof require('multer').MulterError || /이미지|파일만/.test(err.message)) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? '파일 용량이 너무 큽니다.' : err.message });
  }
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: '잘못된 요청입니다.' });
  console.error(err);
  res.status(500).json({ error: '서버 오류가 발생했습니다.' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log('server on :' + port));

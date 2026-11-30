// 업로드 이미지 파일 정리 (uploads 폴더 안의 파일만 지운다)
const fs = require('fs/promises');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '../../uploads');

// DB에 저장된 image_path('/uploads/xxx.png')에 해당하는 파일 삭제. 파일이 없으면 조용히 넘어간다.
async function removeUploadedFile(imagePath) {
  if (!imagePath || !String(imagePath).startsWith('/uploads/')) return;
  const name = path.basename(String(imagePath)); // uploads 폴더 밖 경로 방지
  try {
    await fs.unlink(path.join(UPLOAD_DIR, name));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('이미지 삭제 실패:', e.message);
  }
}

// multer 가 방금 저장한 파일 삭제 (요청이 실패해서 DB에 안 쓰이는 경우)
async function removeUploadedReq(file) {
  if (file && file.filename) await removeUploadedFile('/uploads/' + file.filename);
}

module.exports = { removeUploadedFile, removeUploadedReq };

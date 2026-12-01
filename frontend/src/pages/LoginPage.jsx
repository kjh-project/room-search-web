import { Navigate, useNavigate } from 'react-router-dom';
import { USE_MOCK } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { authorizeUrl } from '../auth/oauth.js';

/**
 * 공식 배포 이미지(public/brand)에서 로고 부분만 잘라 보여 준다. 파일 자체는 수정하지 않음.
 *  - 카카오: 카카오디벨로퍼스 [도구] > [리소스 다운로드] > [카카오 로그인] 의 kakao_login_kr_small.svg (112x46) 중 말풍선 심볼
 *  - 구글: Sign in with Google 브랜드 가이드라인 사전 승인 아이콘(Light, 텍스트 없음, 사각) 중 G 로고
 */
function BrandMark({ src, imgW, imgH, x, y, size }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden="true">
      <img src={src} alt="" width={imgW} height={imgH} style={{ left: -x, top: -y }} />
    </span>
  );
}

export default function LoginPage() {
  const { user, completeLogin } = useAuth();
  const navigate = useNavigate();
  if (user) return <Navigate to="/mypage" replace />;

  const go = async (provider) => {
    if (USE_MOCK) {
      await completeLogin(provider, 'mock-code', '');
      return navigate('/mypage');
    }
    window.location.href = authorizeUrl(provider);
  };

  return (
    <main className="login-page">
      <div className="card">
        <img className="login-logo" src="/logo-192.png" alt="" width="72" height="72" />
        <h1>자취방 탐색기</h1>
        <p className="muted">로그인하면 관심 매물을 저장하고 직접 매물을 등록할 수 있어요.</p>
        <button className="btn kakao social" onClick={() => go('kakao')}>
          <BrandMark src="/brand/kakao_login_kr_small.svg" imgW={112} imgH={46} x={24.5} y={14} size={18} />
          <span>카카오로 시작하기</span>
        </button>
        <button className="btn google social" onClick={() => go('google')}>
          <BrandMark src="/brand/google_signin_light_square@4x.png" imgW={40} imgH={40} x={10} y={10} size={20} />
          <span>Google로 시작하기</span>
        </button>
        <p className="footnote">
          로그인 시 서비스 이용에 필요한 최소 정보(제공자 회원번호, 닉네임)만 저장합니다.
        </p>
      </div>
    </main>
  );
}

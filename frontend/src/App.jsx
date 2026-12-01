import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { trackPageView } from './lib/analytics.js';
import { useAuth } from './auth/AuthContext.jsx';
import MapPage from './pages/MapPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import OAuthCallback from './pages/OAuthCallback.jsx';
import MyPage from './pages/MyPage.jsx';
import ListingFormPage from './pages/ListingFormPage.jsx';
import ChatListPage from './pages/ChatListPage.jsx';
import ChatRoomPage from './pages/ChatRoomPage.jsx';
import ChatBadge from './components/ChatBadge.jsx';
import AdminPage from './pages/AdminPage.jsx';
import { USE_MOCK } from './api/client.js';

function RequireLogin({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return user ? children : <Navigate to="/login" replace />;
}

// 관리자 화면은 화면에서도 막고, 실제 권한은 서버(admins 테이블)에서 다시 확인한다
function RequireAdmin({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace />;
  return user.is_admin ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  // SFR-011: 화면이 바뀔 때마다 page_view (쿼리스트링은 보내지 않음)
  useEffect(() => {
    const titles = { '/': '지도', '/login': '로그인', '/mypage': '마이페이지', '/listings/new': '매물 등록', '/chats': '채팅', '/admin': '관리자' };
    const name = titles[pathname]
      || (pathname.startsWith('/oauth') ? '로그인 처리' : pathname.endsWith('/edit') ? '매물 수정'
        : pathname.startsWith('/chats/') ? '채팅방' : '기타');
    document.title = `${name} | 자취방 탐색기`;
    trackPageView(pathname, document.title);
  }, [pathname]);

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="/logo-64.png" alt="" width="28" height="28" />
          <span>자취방 탐색기</span>
        </Link>
        {USE_MOCK && <span className="badge">목업 모드</span>}
        <nav>
          <Link to="/listings/new" className="nav-item">
            <span className="nav-icon"><img src="/icons/nav-add.svg" alt="" /></span><span className="nav-label">매물 등록</span>
          </Link>
          {user ? (
            <>
              <ChatBadge />
              {user.is_admin && (
                <Link to="/admin" className="nav-item">
                  <span className="nav-icon"><img src="/icons/nav-admin.svg" alt="" /></span><span className="nav-label">관리자</span>
                </Link>
              )}
              <Link to="/mypage" className="nav-item">
                <span className="nav-icon"><img src="/icons/nav-my.svg" alt="" /></span>
                <span className="nav-label"><span className="only-wide">{user.nickname} 님</span><span className="only-narrow">내 정보</span></span>
              </Link>
              <button className="link" onClick={logout}>로그아웃</button>
            </>
          ) : (
            <Link to="/login">로그인</Link>
          )}
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<MapPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/oauth/:provider" element={<OAuthCallback />} />
        <Route path="/mypage" element={<RequireLogin><MyPage /></RequireLogin>} />
        <Route path="/listings/new" element={<RequireLogin><ListingFormPage /></RequireLogin>} />
        <Route path="/listings/:id/edit" element={<RequireLogin><ListingFormPage /></RequireLogin>} />
        <Route path="/chats" element={<RequireLogin><ChatListPage /></RequireLogin>} />
        <Route path="/chats/:roomId" element={<RequireLogin><ChatRoomPage /></RequireLogin>} />
        <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

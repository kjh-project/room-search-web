/** 헤더 "채팅" 링크 + 안 읽은 메시지 수 (SFR-016). 15초마다, 그리고 화면을 옮길 때마다 확인 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import usePolling from '../hooks/usePolling.js';

export default function ChatBadge() {
  const [count, setCount] = useState(0);
  const { pathname } = useLocation();
  const refresh = useCallback(async () => setCount((await api.getUnreadCount()).count), []);
  usePolling(refresh, 15000);
  useEffect(() => { refresh().catch(() => {}); }, [pathname, refresh]); // 채팅방에서 나오면 바로 줄어들게
  return (
    <Link to="/chats" className="chat-link nav-item" aria-label={count > 0 ? `채팅 (안 읽은 메시지 ${count}개)` : '채팅'}>
      <span className="nav-icon">
        <img src="/icons/nav-chat.svg" alt="" />
        {count > 0 && <span className="unread">{count > 99 ? '99+' : count}</span>}
      </span>
      <span className="nav-label">채팅</span>
    </Link>
  );
}

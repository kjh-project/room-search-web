/** SFR-014 내 채팅 목록 — 세입자로 문의한 방 + 집주인으로 받은 문의를 함께 보여 준다 (10초마다 새로고침) */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import usePolling from '../hooks/usePolling.js';
import { formatTime, preview } from '../lib/chat.js';

export default function ChatListPage() {
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState(null);

  usePolling(async () => {
    try {
      setRooms(await api.getChats());
      setError(null);
    } catch (e) {
      setError(e.message);
      setRooms((r) => r || []);
    }
  }, 10000);

  return (
    <main className="mypage">
      <h1>채팅</h1>
      <p className="muted">매물 상세에서 "집주인에게 문의하기"를 누르면 채팅이 시작돼요.</p>
      {error && <p className="error">{error}</p>}
      {!rooms && <p className="muted">불러오는 중…</p>}
      {rooms && rooms.length === 0 && (
        <div className="empty-state">
          <img src="/icons/nav-chat.svg" alt="" />
          <strong>아직 채팅이 없어요</strong>
          <span className="muted">지도에서 마음에 드는 매물을 열고 "집주인에게 문의하기"를 눌러 보세요.</span>
          <Link className="btn" to="/">매물 둘러보기</Link>
        </div>
      )}
      <ul className="chat-list">
        {rooms?.map((r) => (
          <li key={r.id}>
            <Link to={`/chats/${r.id}`}>
              <div className="chat-list-main">
                <strong>{r.other.nickname}</strong>
                <span className={`role-tag ${r.role}`}>{r.role === 'tenant' ? '내가 문의' : '내 매물 문의'}</span>
                <span className="muted chat-listing">{r.listing.title}</span>
                {r.listing.hidden && <span className="tag danger">⚠️ 신고 누적 매물</span>}
                <span className="chat-preview">{preview(r.lastMessage)}</span>
              </div>
              <div className="chat-list-side">
                <span className="muted">{r.lastMessageAt ? formatTime(r.lastMessageAt) : ''}</span>
                {r.unread > 0 && <span className="unread">{r.unread > 99 ? '99+' : r.unread}</span>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

/**
 * SFR-015 메시지 송수신 / SFR-016 읽음 표시 — 1:1 채팅방
 * 3초마다 "마지막으로 받은 id 이후" 메시지만 가져온다(폴링). 탭이 숨겨지면 멈춘다.
 * 메시지는 React 가 글자로만 그리므로 <script> 같은 내용도 실행되지 않는다(XSS 방지).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import usePolling from '../hooks/usePolling.js';
import { track } from '../lib/analytics.js';
import { formatTime, lastId, mergeMessages } from '../lib/chat.js';

const POLL_MS = 3000;
const MAX_LEN = 1000;

export default function ChatRoomPage() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [otherLastRead, setOtherLastRead] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const listRef = useRef(null);
  const msgsRef = useRef(messages);
  msgsRef.current = messages;
  const readRef = useRef(0);

  useEffect(() => {
    setRoom(null); setMessages([]); setLoaded(false); setError(null); readRef.current = 0;
    api.getChat(roomId).then(setRoom).catch((e) => setError(e.message));
  }, [roomId]);

  // 새 메시지 가져오기 + 읽음 처리
  const poll = async () => {
    const r = await api.getMessages(roomId, lastId(msgsRef.current));
    setOtherLastRead(r.otherLastRead);
    if (r.messages.length) setMessages((prev) => mergeMessages(prev, r.messages));
    setLoaded(true);
    const newest = lastId(mergeMessages(msgsRef.current, r.messages));
    if (newest > readRef.current) {
      readRef.current = newest;
      api.markRead(roomId, newest).catch(() => {});
    }
  };
  usePolling(poll, POLL_MS, !!room);

  // 새 메시지가 오면 맨 아래로 (사용자가 위로 올려 읽는 중이면 그대로)
  const nearBottom = useRef(true);
  const onScroll = () => {
    const el = listRef.current;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true); setError(null);
    try {
      const m = await api.sendMessage(roomId, body);
      setMessages((prev) => mergeMessages(prev, [m]));
      setText('');
      nearBottom.current = true;
      track('send_message', { role: room?.role }); // 내용은 보내지 않음
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    // Enter 전송, Shift+Enter 줄바꿈 (한글 조합 중 Enter 는 무시)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
  };

  if (error && !room) return <main className="mypage"><p className="error">{error}</p><Link to="/chats">← 채팅 목록</Link></main>;
  if (!room) return <main className="mypage"><p className="muted">채팅방 불러오는 중…</p></main>;

  // 내가 보낸 마지막 메시지 중 상대가 읽은 것에만 "읽음" 표시
  const myIds = messages.filter((m) => m.sender_id === user.id).map((m) => m.id);
  const lastReadMine = Math.max(0, ...myIds.filter((id) => id <= otherLastRead));

  return (
    <main className="chat-room">
      <header className="chat-head">
        <Link to="/chats" className="link">←</Link>
        <div>
          <strong>{room.other.nickname}</strong>
          <span className={`role-tag ${room.other.role === 'landlord' ? 'landlord' : 'tenant'}`}>
            {room.other.role === 'landlord' ? '집주인' : '세입자'}
          </span>
          <div className="muted">
            {room.listing.title} · {room.listing.room_type} · {Number(room.listing.deposit).toLocaleString()}/{room.listing.rent}만원
          </div>
        </div>
      </header>
      {room.listing.hidden && (
        <p className="hidden-warning" role="alert">
          ⚠️ 이 매물은 허위 매물 신고가 여러 건 접수되어 지도에서 숨김 처리됐어요. 관리자가 확인 중이니 계약·송금 전에 꼭 주의하세요.
        </p>
      )}

      <div className="chat-messages" ref={listRef} onScroll={onScroll}>
        {loaded && messages.length === 0 && (
          <p className="chat-empty">
            {room.role === 'tenant' ? '집주인에게 궁금한 점을 물어보세요. 예) 아직 계약 가능한가요? 방문 가능한 시간이 있을까요?' : '아직 메시지가 없어요.'}
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <div key={m.id} className={`bubble-row ${mine ? 'mine' : 'theirs'}`}>
              <div className="bubble">{m.body}</div>
              <div className="bubble-meta">
                {mine && m.id === lastReadMine && <span className="read">읽음</span>}
                <span>{formatTime(m.created_at)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {error && <p className="error">{error}</p>}
      {room.other.deleted ? (
        <p className="hidden-warning" role="status">상대방이 탈퇴해서 더 이상 메시지를 보낼 수 없어요. 지난 대화는 그대로 볼 수 있어요.</p>
      ) : (
      <form className="chat-input" onSubmit={send}>
        <textarea
          rows={1}
          value={text}
          maxLength={MAX_LEN}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="메시지를 입력하세요"
        />
        <button className="btn" disabled={!text.trim() || sending}>전송</button>
      </form>
      )}
      <p className="footnote chat-note">Enter 전송 · Shift+Enter 줄바꿈 · 새 메시지는 3초마다 확인해요. 계약금 송금 요청 등 금전 거래는 직접 만나 확인한 뒤 진행하세요.</p>
    </main>
  );
}

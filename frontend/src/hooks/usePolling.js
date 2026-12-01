/**
 * 일정 간격으로 fn 을 실행하는 훅 (채팅 폴링용).
 * - 브라우저 탭이 숨겨져 있으면 멈췄다가, 다시 보이면 바로 한 번 실행하고 재개 → 서버 요청 절약
 * - 이전 실행이 끝나기 전에는 다음 실행을 하지 않음 (느린 네트워크에서 요청이 쌓이지 않게)
 */
import { useEffect, useRef } from 'react';

export default function usePolling(fn, intervalMs, enabled = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    let running = false;
    let stopped = false;

    const tick = async () => {
      if (running || stopped) return;
      running = true;
      try { await fnRef.current(); } catch { /* 다음 주기에 다시 시도 */ }
      running = false;
    };
    const start = () => { if (!timer) timer = setInterval(tick, intervalMs); };
    const stop = () => { clearInterval(timer); timer = null; };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { tick(); start(); } else stop();
    };

    tick();
    if (document.visibilityState !== 'hidden') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stopped = true; stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [intervalMs, enabled]);
}

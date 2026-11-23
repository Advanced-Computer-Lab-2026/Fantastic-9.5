import { useEffect, useState } from 'react';
import { getUnreadNotificationCountApi, NOTIFICATIONS_CHANGED } from '../api/notificationsApi.js';

export const NOTIFICATION_REFRESH_MS = 30_000;
const visible = () => document.visibilityState === 'visible';

export function useUnreadNotificationCount(userId) {
  const [state, setState] = useState({ userId: null, count: null });

  useEffect(() => {
    if (!userId) return undefined;
    let controller;
    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      getUnreadNotificationCountApi(request.signal)
        .then(({ unreadCount }) => {
          if (!request.signal.aborted) setState({ userId, count: unreadCount });
        })
        .catch(() => {
          // An unavailable count must not look like a known zero or block navigation.
          if (!request.signal.aborted) setState({ userId, count: null });
        });
    }
    refresh();
    // Poll while the tab is visible; catch up as soon as it becomes visible again.
    const timer = setInterval(() => { if (visible()) refresh(); }, NOTIFICATION_REFRESH_MS);
    const onVisible = () => { if (visible()) refresh(); };
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  return state.userId === userId ? state.count : null;
}

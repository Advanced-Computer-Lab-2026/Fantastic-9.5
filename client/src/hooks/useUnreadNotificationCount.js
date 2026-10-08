import { useEffect, useState } from 'react';
import { getUnreadNotificationCountApi, NOTIFICATIONS_CHANGED } from '../api/notificationsApi.js';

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
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller?.abort();
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);

  return state.userId === userId ? state.count : null;
}

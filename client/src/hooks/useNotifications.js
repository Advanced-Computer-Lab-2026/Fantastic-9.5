import { useEffect, useRef, useState } from 'react';
import { getNotificationsApi, markAllNotificationsReadApi } from '../api/notificationsApi.js';
import { NOTIFICATION_REFRESH_MS } from './useUnreadNotificationCount.js';

export function useNotifications() {
  const [request, setRequest] = useState(() => {
    const saved = window.history.state?.notificationListState;
    return {
      page: Number.isInteger(saved?.page) && saved.page > 0 ? saved.page : 1,
      status: ['all', 'unread', 'read'].includes(saved?.status) ? saved.status : 'all',
      version: 0,
    };
  });
  const [state, setState] = useState({ notifications: [], pagination: null, loading: true, error: '' });
  const [pendingId, setPendingId] = useState('');
  const [actionError, setActionError] = useState('');
  const actionController = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getNotificationsApi(request.page, request.status, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ ...data, loading: false, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ notifications: [], pagination: null, loading: false, error: error.message });
        }
      });
    return () => controller.abort();
  }, [request]);

  useEffect(() => () => actionController.current?.abort(), []);

  // Background refresh: re-fetch the current page every 30 s while the tab is visible (and when it
  // becomes visible), keeping the list on screen. Skipped while marking something as read.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible' || actionController.current) return;
      setRequest((current) => ({ ...current, version: current.version + 1 }));
    };
    const timer = setInterval(refresh, NOTIFICATION_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  function loadPage(page, status = request.status) {
    window.history.replaceState({
      ...(window.history.state ?? {}),
      notificationListState: { page, status },
    }, '');
    actionController.current?.abort();
    actionController.current = null;
    setPendingId('');
    setActionError('');
    setState({ notifications: [], pagination: null, loading: true, error: '' });
    setRequest((current) => ({ page, status, version: current.version + 1 }));
  }

  async function markAllAsRead() {
    if (actionController.current) return;
    const controller = new AbortController();
    actionController.current = controller;
    setPendingId('all');
    setActionError('');
    try {
      await markAllNotificationsReadApi(controller.signal);
      if (!controller.signal.aborted) setRequest((current) => ({ ...current, version: current.version + 1 }));
    } catch (error) {
      if (!controller.signal.aborted) setActionError(error.message);
    } finally {
      if (actionController.current === controller) {
        actionController.current = null;
        setPendingId('');
      }
    }
  }

  return { ...state, page: state.pagination?.page ?? request.page, status: request.status,
    pendingId, actionError, loadPage, markAllAsRead };
}

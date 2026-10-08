import { useEffect, useRef, useState } from 'react';
import { getNotificationsApi, markNotificationReadApi, markAllNotificationsReadApi } from '../api/notificationsApi.js';

export function useNotifications() {
  const [request, setRequest] = useState({ page: 1, status: 'all', version: 0 });
  const [state, setState] = useState({ notifications: [], pagination: null, loading: true, error: '' });
  const [pendingId, setPendingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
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

  function loadPage(page, status = request.status) {
    actionController.current?.abort();
    actionController.current = null;
    setPendingId('');
    setActionError('');
    setNotice('');
    setState({ notifications: [], pagination: null, loading: true, error: '' });
    setRequest((current) => ({ page, status, version: current.version + 1 }));
  }

  async function markAsRead(id) {
    if (actionController.current) return;
    const controller = new AbortController();
    actionController.current = controller;
    setPendingId(id);
    setActionError('');
    setNotice('');
    try {
      const result = id === 'all'
        ? await markAllNotificationsReadApi(controller.signal)
        : await markNotificationReadApi(id, controller.signal);
      if (!controller.signal.aborted) {
        setNotice(id === 'all'
          ? (result.markedCount === 0 ? 'No unread notifications to mark.'
            : `${result.markedCount} notification${result.markedCount === 1 ? '' : 's'} marked as read.`)
          : 'Notification marked as read.');
        setState((current) => ({ ...current, loading: true, error: '' }));
        setRequest((current) => ({ ...current, version: current.version + 1 }));
      }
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
    pendingId, actionError, notice, loadPage, markAsRead, markAllAsRead: () => markAsRead('all') };
}

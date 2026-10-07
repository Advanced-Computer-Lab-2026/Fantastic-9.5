import { useEffect, useRef, useState } from 'react';
import { getNotificationsApi, markNotificationReadApi } from '../api/notificationsApi.js';

export function useNotifications() {
  const [request, setRequest] = useState({ page: 1, version: 0 });
  const [state, setState] = useState({ notifications: [], pagination: null, loading: true, error: '' });
  const [pendingId, setPendingId] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const actionController = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getNotificationsApi(request.page, controller.signal)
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

  function loadPage(page) {
    actionController.current?.abort();
    actionController.current = null;
    setPendingId('');
    setActionError('');
    setNotice('');
    setState({ notifications: [], pagination: null, loading: true, error: '' });
    setRequest((current) => ({ page, version: current.version + 1 }));
  }

  async function markAsRead(id) {
    if (actionController.current) return;
    const controller = new AbortController();
    actionController.current = controller;
    setPendingId(id);
    setActionError('');
    setNotice('');
    try {
      const { notification } = await markNotificationReadApi(id, controller.signal);
      if (!controller.signal.aborted) {
        setState((current) => ({ ...current, notifications: current.notifications.map((item) => (
          item.id === notification.id ? notification : item
        )) }));
        setNotice('Notification marked as read.');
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

  return { ...state, page: request.page, pendingId, actionError, notice, loadPage, markAsRead };
}

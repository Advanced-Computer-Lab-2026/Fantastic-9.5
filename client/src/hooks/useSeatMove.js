import { useEffect, useRef, useState } from 'react';
import { moveForPriorityApi } from '../api/seatManagementApi.js';

// Submits one graduation-priority seat move. `key` identifies the open group, so an error from one
// group never shows on another.
export function useSeatMove(key) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(null);
  const action = useRef(null);
  useEffect(() => () => action.current?.abort(), []);

  async function submit(body) {
    if (action.current) return false;
    const controller = new AbortController();
    action.current = controller;
    setSaving(true); setFailure(null);
    try {
      await moveForPriorityApi(body, controller.signal);
      return true;
    } catch (caught) {
      if (!controller.signal.aborted) setFailure({ key, message: caught.message });
      return false;
    } finally {
      if (!controller.signal.aborted) setSaving(false);
      if (action.current === controller) action.current = null;
    }
  }
  return { saving, error: failure?.key === key ? failure.message : '', submit };
}

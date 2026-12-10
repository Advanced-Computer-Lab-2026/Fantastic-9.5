import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyCopilotOptionApi, generateCopilotRunApi, getCopilotContextApi, readNoteConstraintsApi,
} from '../api/copilotApi.js';

const NO_ERROR = { message: '', details: [] };

// Schedule Copilot for one advising student: constraints, note reading, generating and applying options.
// The student's note is read on its own once the context loads (when `canEdit` and AI is configured), unless
// the restored run already holds its constraints; the server keeps each reading until the note changes.
// `apply` resolves to the success message, or null when it failed (the error is in actionError).
export function useCopilot(studentId, { canEdit = true } = {}) {
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', context: null, error: '' });
  const [constraints, setConstraints] = useState([]);
  const [keepExisting, setKeepExisting] = useState(true);
  const [run, setRun] = useState(null);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState(NO_ERROR);
  const [noteUnmatched, setNoteUnmatched] = useState([]);
  const [noteRead, setNoteRead] = useState(null);
  const [noteError, setNoteError] = useState('');
  const canEditRef = useRef(canEdit);
  const [now, setNow] = useState(() => Date.now());
  const key = `${studentId}:${reloadKey}`;
  const loading = loaded.key !== key;
  useEffect(() => { canEditRef.current = canEdit; }, [canEdit]);

  // A failed reading is reported beside the note (not as a panel error), so generating still works without it.
  const readNote = useCallback(async () => {
    setBusy('note');
    setNoteError('');
    try {
      const result = await readNoteConstraintsApi(studentId);
      setConstraints((current) => [...current.filter((item) => item.source !== 'note'), ...result.constraints]);
      setNoteUnmatched(result.unmatched);
      setNoteRead({ added: result.constraints.length, alreadyRanked: result.alreadyRanked ?? 0 });
    } catch (failure) {
      setNoteError(failure.message);
    } finally {
      setBusy('');
    }
  }, [studentId]);

  useEffect(() => {
    const controller = new AbortController();
    getCopilotContextApi(studentId, controller.signal)
      .then((context) => {
        setLoaded({ key, context, error: '' });
        const latest = context.latestRun;
        setConstraints(latest?.constraints ?? context.constraints);
        setKeepExisting(latest?.settings.keepExistingCourses ?? true);
        setRun(latest);
        setSelectedOptionId(latest?.options[0]?.optionId ?? null);
        const noteAlreadyUsed = latest?.constraints.some((item) => item.source === 'note');
        if (context.note && context.aiAvailable && canEditRef.current && !noteAlreadyUsed) readNote();
      })
      .catch((failure) => { if (!controller.signal.aborted) setLoaded({ key, context: null, error: failure.message }); });
    return () => controller.abort();
  }, [studentId, key, readNote]);

  // Options expire on the server after a while; a clock tick lets the panel say so without a reload.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const reload = useCallback(() => {
    setActionError(NO_ERROR);
    setNoteUnmatched([]);
    setNoteRead(null);
    setNoteError('');
    setReloadKey((value) => value + 1);
  }, []);

  async function act(kind, action) {
    setBusy(kind);
    setActionError(NO_ERROR);
    try {
      return await action();
    } catch (failure) {
      setActionError({ message: failure.message, details: failure.details ?? [] });
      return null;
    } finally {
      setBusy('');
    }
  }

  const toggleConstraint = (constraintKey) => setConstraints((current) => current.map((item) =>
    (item.key === constraintKey ? { ...item, enabled: !item.enabled } : item)));



  const generate = (draftVersion) => act('generate', async () => {
    const next = await generateCopilotRunApi(studentId, { expectedVersion: draftVersion, keepExistingCourses: keepExisting, constraints });
    setRun(next);
    setSelectedOptionId(next.options[0]?.optionId ?? null);
    return next;
  });

  const apply = (optionId, draftVersion) => act('apply', async () => {
    const result = await applyCopilotOptionApi(run.id, optionId, draftVersion);
    setRun(result.run);
    return `Option ${optionId} applied to the draft. Seats were updated. Check the timetable, then continue as usual.`;
  });

  return {
    context: loaded.context, loading, error: loaded.error, reload,
    constraints, toggleConstraint, keepExisting, setKeepExisting,
    readNote, readingNote: busy === 'note', noteUnmatched, noteRead, noteError,
    generate, generating: busy === 'generate',
    apply, applying: busy === 'apply',
    run, expired: Boolean(run && new Date(run.expiresAt).getTime() < now), selectedOptionId, selectOption: setSelectedOptionId,
    actionError, busy: Boolean(busy),
  };
}

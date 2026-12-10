import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyCopilotOptionApi, generateCopilotRunApi, getCopilotContextApi, readNoteConstraintsApi,
} from '../api/copilotApi.js';

const NO_ERROR = { message: '', details: [] };

// Same content, whatever its position or key: how a constraint is recognised across runs and readings.
const contentKey = ({ kind, day, startMinute, endMinute, course, groupNumber }) => JSON.stringify([kind, day ?? null,
  startMinute ?? null, endMinute ?? null, course ? String(course._id ?? course) : null, groupNumber ?? null]);
const rankedKeys = (constraints) => constraints.filter((item) => item.source === 'preference').map(contentKey).join('|');

// Keeps the Advisor's "switched off" choices from the last run for constraints that still exist.
function withSwitches(constraints, switchedOff) {
  return constraints.map((item) => (switchedOff.has(contentKey(item)) ? { ...item, enabled: false } : item));
}

// Schedule Copilot for one advising student: constraints, note reading, generating and applying options.
// Constraints always start from the student's current preferences (never the last run's copy, which may be
// out of date), with the Advisor's switches from the last run kept. The note is read on its own once the
// context loads (when `canEdit` and AI is configured); the server keeps each reading until the note changes.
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
  const switchedOffRef = useRef(new Set());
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
      setConstraints((current) => [...current.filter((item) => item.source !== 'note'), ...withSwitches(result.constraints, switchedOffRef.current)]);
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
        const off = new Set((latest?.constraints ?? []).filter((item) => !item.enabled).map(contentKey));
        switchedOffRef.current = off;
        setConstraints(withSwitches(context.constraints, off));
        setKeepExisting(latest?.settings.keepExistingCourses ?? true);
        setRun(latest);
        setSelectedOptionId(latest?.options[0]?.optionId ?? null);
        if (context.note && context.aiAvailable && canEditRef.current) readNote();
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
    // The server rebuilt the ranked preferences from what the student saved: show exactly what was used.
    setConstraints(next.constraints);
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
    preferencesChanged: Boolean(run && rankedKeys(run.constraints) !== rankedKeys(constraints)),
    generate, generating: busy === 'generate',
    apply, applying: busy === 'apply',
    run, expired: Boolean(run && new Date(run.expiresAt).getTime() < now), selectedOptionId, selectOption: setSelectedOptionId,
    actionError, busy: Boolean(busy),
  };
}

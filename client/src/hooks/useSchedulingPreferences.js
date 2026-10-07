import { useEffect, useState } from 'react';
import { getMyPreferencesApi, saveMyPreferencesApi } from '../api/preferencesApi.js';

function timeLabel(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function toRow(item) {
  return { ...item, key: crypto.randomUUID(), day: item.day ?? '', course: item.course ?? '',
    groupNumber: item.groupNumber ?? '', startTime: timeLabel(item.startMinute ?? 540), endTime: timeLabel(item.endMinute ?? 720) };
}

function toItem(row, minutesPerDay) {
  const item = { kind: row.kind };
  if (row.kind === 'preferredGroup') return { ...item, course: row.course, groupNumber: Number(row.groupNumber) };
  if (row.kind.endsWith('TimeRange')) {
    const parse = (value) => {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(value)) return NaN;
      const [hour, minute] = value.split(':').map(Number); return hour * 60 + minute;
    };
    const startMinute = parse(row.startTime); const endMinute = parse(row.endTime);
    if (!Number.isInteger(startMinute) || !Number.isInteger(endMinute) || endMinute <= startMinute || endMinute > minutesPerDay) {
      throw new Error('Enter each time range as HH:MM with the end after the start. Use 24:00 for the end of the day.');
    }
    if (row.day) item.day = row.day;
    return { ...item, startMinute, endMinute };
  }
  return { ...item, day: row.day };
}

export function useSchedulingPreferences() {
  const [term, setTerm] = useState('');
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    getMyPreferencesApi(term, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setData({ ...result, observedAt: Date.now() }); setItems((result.preference?.items ?? []).map(toRow));
      setNote(result.preference?.note ?? ''); setError('');
    }).catch((requestError) => { if (!controller.signal.aborted) setError(requestError.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [term, refreshKey]);
  const serverNow = data ? new Date(data.serverTime).getTime() + Math.max(0, now - data.observedAt) : now;
  const canEdit = Boolean(!loading && !error && data?.canEdit && serverNow < new Date(data.term?.advisingDeadline).getTime());
  function reload() {
    setLoading(true); setError(''); setSaveError(''); setNotice(''); setRefreshKey((key) => key + 1);
  }
  function changeTerm(value) {
    setTerm(value); setData(null); setItems([]); setNote(''); setLoading(true); setError(''); setSaveError(''); setNotice('');
  }
  function changeItem(key, changes) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...changes } : item)); setNotice(''); setSaveError('');
  }
  function move(index, direction) {
    setItems((current) => {
      const next = [...current]; const other = index + direction;
      if (other < 0 || other >= next.length) return current;
      [next[index], next[other]] = [next[other], next[index]]; return next;
    }); setNotice('');
  }
  async function save() {
    if (!canEdit || saving) return;
    setSaveError(''); setNotice(''); setSaving(true);
    try {
      const preference = await saveMyPreferencesApi({ term: data.term._id, items: items.map((item) => toItem(item, data.minutesPerDay)),
        note, expectedVersion: data.preference ? data.preference.__v ?? 0 : null });
      setData((current) => ({ ...current, preference })); setItems(preference.items.map(toRow)); setNote(preference.note ?? '');
      setNotice('Your scheduling preferences are saved in priority order.');
    } catch (requestError) { setSaveError(requestError.message); }
    finally { setSaving(false); }
  }
  return { data, items, note, loading, error, saveError, saving, notice, canEdit, reload, changeTerm, changeItem, move, save,
    add: () => { setItems((current) => [...current, toRow({ kind: data.kinds[0], day: data.weekDays[0] })]); setNotice(''); },
    remove: (key) => { setItems((current) => current.filter((item) => item.key !== key)); setNotice(''); },
    changeNote: (value) => { setNote(value); setNotice(''); } };
}

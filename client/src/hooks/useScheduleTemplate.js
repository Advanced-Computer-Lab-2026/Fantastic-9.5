import { useEffect, useRef, useState } from 'react';
import { createTemplateApi, getTemplateOptionsApi } from '../api/scheduleTemplatesApi.js';

export function useScheduleTemplate() {
  const [scope, setScope] = useState({ term: '', major: '', semester: '' });
  const [options, setOptions] = useState({ terms: [], majors: [], semesters: [], offerings: [], weekDays: [] });
  const [entries, setEntries] = useState([]);
  const [groupNumber, setGroupNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [created, setCreated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getTemplateOptionsApi(scope, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) { setOptions(data); setLoadError(''); }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [scope, refreshKey]);

  function changeScope(name, value) {
    setScope((current) => ({ ...current, [name]: value }));
    setEntries([]);
    setOptions((current) => ({ ...current, offerings: [] }));
    setLoading(true);
    setLoadError('');
    setSaveError('');
  }

  function toggleCourse(offeringId) {
    setSaveError('');
    setEntries((current) => current.some((entry) => entry.offering === offeringId)
      ? current.filter((entry) => entry.offering !== offeringId)
      : [...current, { offering: offeringId }]);
  }

  function changeSlot(offeringId, type, slotId) {
    setSaveError('');
    setEntries((current) => current.map((entry) => {
      if (entry.offering !== offeringId) return entry;
      const updated = { ...entry };
      if (slotId) updated[`${type}Slot`] = slotId;
      else delete updated[`${type}Slot`];
      return updated;
    }));
  }

  function refresh() {
    setLoading(true);
    setLoadError('');
    setEntries([]);
    setRefreshKey((key) => key + 1);
  }

  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const result = await createTemplateApi({
        ...scope, semester: Number(scope.semester), groupNumber: Number(groupNumber), entries,
      });
      setCreated(result);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function createAnother() {
    setCreated(null);
    setGroupNumber('');
    setSaveError('');
    refresh();
  }

  return { scope, options, entries, groupNumber, loading, saving, loadError, saveError, created,
    changeScope, toggleCourse, changeSlot, setGroupNumber, refresh, submit, createAnother };
}

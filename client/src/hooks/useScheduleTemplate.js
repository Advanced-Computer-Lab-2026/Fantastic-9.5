import { useEffect, useRef, useState } from 'react';
import { createTemplateApi, getTemplateOptionsApi, getTemplateApi, updateTemplateApi } from '../api/scheduleTemplatesApi.js';

export function useScheduleTemplate(templateId = '') {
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
  const [reloadKey, setReloadKey] = useState(0);
  const [initial, setInitial] = useState(null);
  const [detailLoading, setDetailLoading] = useState(Boolean(templateId));
  const [detailError, setDetailError] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    if (!templateId) return undefined;
    const controller = new AbortController();
    getTemplateApi(templateId, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setInitial(data);
      setScope({ term: data.template.term, major: data.template.major, semester: String(data.template.semester) });
      setGroupNumber(String(data.template.groupNumber));
      setEntries(data.template.entries);
      setIsPublished(data.template.isPublished);
      setOptions(data.options);
      setLoadError('');
      setDetailError('');
      setSaveError('');
    }).catch((error) => {
      if (!controller.signal.aborted) setDetailError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) { setLoading(false); setDetailLoading(false); }
    });
    return () => controller.abort();
  }, [templateId, reloadKey]);

  useEffect(() => {
    if (templateId && !initial) return undefined;
    const controller = new AbortController();
    getTemplateOptionsApi(scope, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setOptions((current) => {
          if (!templateId) return data;
          const sameScope = initial && scope.term === initial.template.term
            && scope.major === initial.template.major && Number(scope.semester) === initial.template.semester;
          const previous = [...current.offerings, ...(sameScope ? initial.options.offerings : [])];
          const byId = new Map(previous.map((offering) => [offering._id, offering]));
          for (const offering of data.offerings) byId.delete(offering._id);
          return { ...data, offerings: [...data.offerings, ...[...byId.values()].map((offering) => ({ ...offering, isAvailable: false }))] };
        });
        setLoadError('');
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [scope, refreshKey, templateId, initial]);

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
    if (!templateId) setEntries([]);
    setRefreshKey((key) => key + 1);
  }

  function reloadSaved() {
    setLoading(true);
    setDetailLoading(true);
    setDetailError('');
    setLoadError('');
    setReloadKey((key) => key + 1);
  }

  // `publish` sets the publication status saved with the template (true: Create & publish / Save & publish,
  // false: Save as draft / Unpublish); left out, an edit keeps the current status. Resolves to the saved
  // template, or null when the save failed (the error is in saveError).
  async function submit(publish) {
    if (submitting.current) return null;
    submitting.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const input = {
        ...scope, semester: Number(scope.semester), groupNumber: Number(groupNumber), entries,
        isPublished: publish ?? isPublished,
      };
      const result = templateId
        ? await updateTemplateApi(templateId, { ...input, expectedVersion: initial.template.__v ?? 0 })
        : await createTemplateApi(input);
      setCreated(result);
      return result;
    } catch (error) {
      setSaveError(error.message);
      return null;
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  // Back to the last saved version (editing) or an empty form (creating).
  function discard() {
    setSaveError('');
    setCreated(null);
    if (templateId) { reloadSaved(); return; }
    setScope({ term: '', major: '', semester: '' });
    setGroupNumber('');
    setEntries([]);
    setOptions((current) => ({ ...current, offerings: [] }));
  }

  // Unsaved edits: anything differing from the loaded template, or anything entered on a new one.
  const saved = initial?.template;
  const comparable = (list) => JSON.stringify([...list].map((entry) => Object.keys(entry).sort()
    .reduce((out, key) => ({ ...out, [key]: entry[key] }), {})).sort((a, b) => a.offering.localeCompare(b.offering)));
  const dirty = saved
    ? scope.term !== saved.term || scope.major !== saved.major || Number(scope.semester) !== saved.semester
      || Number(groupNumber) !== saved.groupNumber || comparable(entries) !== comparable(saved.entries)
    : !templateId && Boolean(scope.term || scope.major || scope.semester || groupNumber || entries.length);

  return { scope, options, entries, groupNumber, loading: loading || detailLoading, saving,
    loadError: detailError || loadError, detailError, saveError, created, dirty,
    initial, isPublished, setIsPublished, reloadSaved, discard,
    changeScope, toggleCourse, changeSlot, setGroupNumber, refresh, submit };
}

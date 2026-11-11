import { useState } from 'react';
import { duplicateOfferingsApi } from '../api/courseOfferingsApi.js';

// #24: runs one copy and keeps its report (copied, skipped, conflicts) or error for display.
export function useDuplicateOfferings() {
  const [state, setState] = useState({ running: false, report: null, error: '' });

  async function duplicate(sourceTermId, targetTermId) {
    setState({ running: true, report: null, error: '' });
    try {
      const report = await duplicateOfferingsApi(sourceTermId, targetTermId);
      setState({ running: false, report, error: '' });
      return report;
    } catch (error) {
      setState({ running: false, report: null, error: error.message });
      return null;
    }
  }

  const reset = () => setState({ running: false, report: null, error: '' });
  return { ...state, duplicate, reset };
}

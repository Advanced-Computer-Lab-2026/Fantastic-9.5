import { useEffect, useState } from 'react';
import { getTermsApi } from '../api/termsApi.js';

// Academic terms for the offerings filters and the create form.
export function useOfferingTerms() {
  const [state, setState] = useState({ terms: [], loading: true, error: '' });

  useEffect(() => {
    let current = true;
    getTermsApi()
      .then((terms) => current && setState({ terms, loading: false, error: '' }))
      .catch((error) => current && setState({ terms: [], loading: false, error: error.message }));
    return () => { current = false; };
  }, []);

  return state;
}

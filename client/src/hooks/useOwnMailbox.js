import { useEffect, useState } from 'react';
import { openOwnMailboxApi } from '../api/mailboxApi.js';

// For a signed-in user opening their own mailbox: the server sets the mailbox cookie
// from the app session, so no security question is needed. Loading is derived from
// `version`; `retry` re-opens it (e.g. after the mailbox session expires).
export function useOwnMailbox(enabled) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ version: -1, email: '', error: '' });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    openOwnMailboxApi()
      .then((data) => { if (!cancelled) setResult({ version, email: data.email, error: '' }); })
      .catch((error) => { if (!cancelled) setResult({ version, email: '', error: error.message }); });
    return () => { cancelled = true; };
  }, [enabled, version]);

  const settled = result.version === version;
  return {
    email: enabled && settled ? result.email : '',
    error: enabled && settled ? result.error : '',
    loading: enabled && !settled,
    version,
    retry: () => setVersion((v) => v + 1),
  };
}

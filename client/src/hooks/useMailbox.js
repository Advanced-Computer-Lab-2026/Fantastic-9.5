import { useEffect, useState } from 'react';
import { getMailboxApi } from '../api/mailboxApi.js';

// Loads the unlocked mailbox's messages; `version` bumps to force a refresh. Loading is
// derived: a request is pending until a result for the current key arrives. `locked`
// means the mailbox session expired and the security question is needed again.
export function useMailbox() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ version: -1, messages: [], error: '', locked: false });

  useEffect(() => {
    const controller = new AbortController();
    getMailboxApi(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ version, messages: data.messages, error: '', locked: false });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ version, messages: [], error: error.message, locked: error.status === 401 });
        }
      });
    return () => controller.abort();
  }, [version]);

  const settled = result.version === version;
  return {
    messages: settled ? result.messages : [],
    error: settled ? result.error : '',
    locked: settled && result.locked,
    loading: !settled,
    refresh: () => setVersion((v) => v + 1),
  };
}

import { useCallback, useRef, useState } from 'react';

// Replaces window.confirm with the in-app ConfirmDialog.
//   const { confirm, dialogProps } = useConfirm();
//   if (!(await confirm({ title, message, confirmLabel, destructive }))) return;
//   ...render <ConfirmDialog {...dialogProps} /> once in the page.
export function useConfirm() {
  const [options, setOptions] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((next) => new Promise((resolve) => {
    resolver.current = resolve;
    setOptions(next);
  }), []);

  const onResult = useCallback((result) => {
    resolver.current?.(result);
    resolver.current = null;
    setOptions(null);
  }, []);

  return { confirm, dialogProps: { options, onResult } };
}

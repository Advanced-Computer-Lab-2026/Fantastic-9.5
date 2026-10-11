import { useEffect, useRef, useState } from 'react';
import { getMyWalletApi } from '../api/walletApi.js';

export function useWallet() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const olderRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getMyWalletApi('', controller.signal).then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); setNotice('Wallet is up to date.'); }
    }).catch((requestError) => { if (!controller.signal.aborted) setError(requestError.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); olderRequest.current?.abort(); };
  }, [refreshKey]);

  function refresh() {
    olderRequest.current?.abort(); olderRequest.current = null;
    setLoading(true); setLoadingMore(false); setError(''); setMoreError(''); setNotice('');
    setRefreshKey((key) => key + 1);
  }
  async function loadOlder() {
    if (loading || loadingMore || olderRequest.current || !data?.nextCursor) return;
    const controller = new AbortController(); olderRequest.current = controller;
    setLoadingMore(true); setMoreError(''); setNotice('');
    try {
      const result = await getMyWalletApi(data.nextCursor, controller.signal);
      if (controller.signal.aborted) return;
      setData((current) => {
        const seen = new Set(current.transactions.map((item) => item._id));
        return { ...result, transactions: [...current.transactions, ...result.transactions.filter((item) => !seen.has(item._id))] };
      });
      setNotice('Older transactions loaded.');
    } catch (requestError) { if (!controller.signal.aborted) setMoreError(requestError.message); }
    finally {
      if (olderRequest.current === controller) olderRequest.current = null;
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }
  return { data, loading, error, loadingMore, moreError, notice, refresh, loadOlder };
}

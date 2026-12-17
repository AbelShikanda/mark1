import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../api';
import { fetchUpdateStatus, type UpdateStatus } from '../updates';

/**
 * Read-only GitHub release status for the update bell and Settings card.
 * A failed check never interrupts the dashboard; it is surfaced in-place.
 */
export function useUpdateStatus() {
  const [data, setData] = useState<UpdateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const requestId = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async (force = false) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchUpdateStatus(force);
      if (!mounted.current || id !== requestId.current) return;
      setData(next);
    } catch (err) {
      if (!mounted.current || id !== requestId.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  return { data, loading, error, refresh };
}

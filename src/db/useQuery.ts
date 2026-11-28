import { useEffect, useState } from 'react';
import { useDb } from './DbProvider';
import { useData } from '../state/store';

export function useQuery<T = any>(sql: string, params: any[] = []) {
  const db = useDb();
  const version = useData(s => s.version);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(params);
  useEffect(() => {
    let live = true;
    db.getAllAsync<T>(sql, params)
      .then(r => { if (live) { setRows(r); setLoading(false); setError(null); } })
      .catch(e => { if (live) { setError(String(e?.message ?? e)); setLoading(false); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, sql, version, key]);
  return { rows, loading, error };
}

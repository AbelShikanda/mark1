import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../api';

/**
 * Shared client/target collection logic: list, create, update, delete with one
 * normalised shape so the Targets and Clients pages stay in lockstep.
 *
 * Backend contracts: GET/POST /{kind}-batches, PATCH/DELETE /{kind}-batches/:id
 * payload uses { group_ids | client_ids | target_ids } and responses carry the
 * matching ids list + counts. Target collections use /target-collections.
 */

export type BatchKind = 'group' | 'client' | 'target';

export type Batch = {
  id: number;
  name: string;
  description: string | null;
  ids: number[];
  itemCount: number;
  campaignCount: number;
  created_at: string | null;
  updated_at: string | null;
};

type RawBatch = {
  id: number;
  name: string;
  description: string | null;
  group_ids?: number[];
  client_ids?: number[];
  target_ids?: number[];
  group_count?: number;
  client_count?: number;
  target_count?: number;
  campaign_count?: number;
  use_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
};

function normalize(kind: BatchKind, raw: RawBatch): Batch {
  const ids = kind === 'group'
    ? raw.group_ids ?? []
    : kind === 'target'
      ? raw.target_ids ?? []
      : raw.client_ids ?? [];
  const count = kind === 'group'
    ? raw.group_count
    : kind === 'target'
      ? raw.target_count
      : raw.client_count;
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description ?? null,
    ids: Array.isArray(ids) ? ids : [],
    itemCount: Number(count ?? ids.length),
    campaignCount: Number(raw.campaign_count ?? raw.use_count ?? 0),
    created_at: raw.created_at ?? null,
    updated_at: raw.updated_at ?? null,
  };
}

function toPayload(kind: BatchKind, name: string, description: string, ids: number[]) {
  if (kind === 'group') return { name, description, group_ids: ids };
  if (kind === 'target') return { name, description, target_ids: ids };
  return { name, description, client_ids: ids };
}

export function useBatches(kind: BatchKind) {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const base = kind === 'target' ? '/target-collections' : `/${kind}-batches`;

  const reload = useCallback(async () => {
    const res = await api.get<RawBatch[]>(base);
    const list = Array.isArray(res.data) ? res.data.map((batch) => normalize(kind, batch)) : [];
    setBatches(list);
    setLoaded(true);
    return list;
  }, [base, kind]);

  const create = useCallback(
    async (name: string, description: string, ids: number[]) => {
      const res = await api.post<RawBatch>(base, toPayload(kind, name, description, ids));
      await reload();
      return normalize(kind, res.data);
    },
    [base, kind, reload],
  );

  const update = useCallback(
    async (id: number, name: string, description: string, ids: number[]) => {
      const res = await api.patch<RawBatch>(`${base}/${id}`, toPayload(kind, name, description, ids));
      await reload();
      return normalize(kind, res.data);
    },
    [base, kind, reload],
  );

  const remove = useCallback(
    async (id: number) => {
      await api.delete(`${base}/${id}`);
      await reload();
    },
    [base, reload],
  );

  useEffect(() => {
    reload().catch(() => setLoaded(true));
  }, [reload]);

  return { batches, loaded, reload, create, update, remove };
}

export function batchErrorMessage(err: unknown): string {
  return getErrorMessage(err);
}

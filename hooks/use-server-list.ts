'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/analytique/api-error';
import { loadServerList } from '@/lib/offline/load-server-list';

export type ServerListConfig<T extends { id: string }> = {
  /** Clé du cache de lecture. Inclure les filtres : une liste filtrée ne doit pas en écraser une autre. */
  cacheKey: string;
  fetchList: () => Promise<T[]>;
  /** Doit renvoyer l'élément tel que le serveur l'a enregistré. */
  saveItem?: (item: T, isUpdate: boolean) => Promise<T>;
  deleteItem?: (id: string) => Promise<unknown>;
  sort?: (a: T, b: T) => number;
  labels: {
    loadFailure: string;
    saveFailure?: string;
    deleteFailure?: string;
    created?: string;
    updated?: string;
    deleted?: string;
  };
};

/**
 * Liste gérée par le serveur : lecture (avec repli sur les dernières données réelles), puis
 * enregistrement et suppression, annoncés comme réussis seulement quand le serveur a répondu oui.
 */
export function useServerList<T extends { id: string }>(config: ServerListConfig<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingCache, setUsingCache] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;
  const requestRef = useRef(0);
  const { cacheKey } = config;

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    const { fetchList, sort, labels } = configRef.current;
    setLoading(true);
    try {
      const result = await loadServerList<T[]>({
        cacheKey,
        fetcher: fetchList,
        emptyValue: [],
        failureMessage: labels.loadFailure,
      });
      // Une réponse en retard (période changée entre-temps) ne doit pas remplacer la bonne.
      if (request !== requestRef.current) return;
      setItems(sort ? [...result.data].sort(sort) : result.data);
      setUsingCache(result.fromCache);
      setError(result.notice);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async (item: T): Promise<T> => {
    const { saveItem, sort, labels } = configRef.current;
    if (!saveItem) throw new Error('Enregistrement non pris en charge.');
    const isUpdate = items.some((x) => x.id === item.id);
    try {
      const saved = await saveItem(item, isUpdate);
      setItems((prev) => {
        const next = prev.some((x) => x.id === saved.id)
          ? prev.map((x) => (x.id === saved.id ? saved : x))
          : [...prev, saved];
        return sort ? next.sort(sort) : next;
      });
      toast.success((isUpdate ? labels.updated : labels.created) ?? 'Enregistré');
      return saved;
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, labels.saveFailure ?? "Impossible d'enregistrer."));
      throw err;
    }
  }, [items]);

  const remove = useCallback(async (id: string): Promise<void> => {
    const { deleteItem, labels } = configRef.current;
    if (!deleteItem) throw new Error('Suppression non prise en charge.');
    try {
      await deleteItem(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      toast.success(labels.deleted ?? 'Supprimé');
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, labels.deleteFailure ?? 'Suppression impossible.'));
      throw err;
    }
  }, []);

  return { items, setItems, loading, error, usingCache, reload: load, save, remove };
}

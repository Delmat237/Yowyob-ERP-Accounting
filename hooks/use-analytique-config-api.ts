'use client';

import { useCallback, useEffect, useState } from 'react';
import { unwrapApiData } from '@/lib/analytique/analytique-api';
import {
  mapConfigurationAnalytiqueDtoToUi,
  mapConfigurationAnalytiqueUiToDto,
} from '@/lib/analytique/analytique-mappers';
import { DEFAULT_CONFIG, type AnalytiqueConfig } from '@/lib/analytique/analytique-config-store';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { loadServerList } from '@/lib/offline/load-server-list';
import { AccountingAnalytiqueConfigService } from '@/src/lib2/services/AccountingAnalytiqueConfigService';

export function useAnalytiqueConfigApi() {
  const [config, setConfig] = useState<AnalytiqueConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingCache, setUsingCache] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadServerList<AnalytiqueConfig>({
        cacheKey: CA_CACHE_KEYS.CONFIG,
        fetcher: async () =>
          mapConfigurationAnalytiqueDtoToUi(
            unwrapApiData(
              await AccountingAnalytiqueConfigService.getConfig(),
              'Impossible de charger la configuration analytique.',
            ),
          ),
        emptyValue: DEFAULT_CONFIG,
        failureMessage: 'Impossible de charger la configuration analytique.',
      });
      setConfig(result.data);
      setUsingCache(result.fromCache);
      setError(result.notice);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Enregistre sur le serveur ; l'erreur remonte à l'écran, qui l'affiche. */
  const saveConfig = useCallback(async (next: AnalytiqueConfig) => {
    const saved = mapConfigurationAnalytiqueDtoToUi(
      unwrapApiData(
        await AccountingAnalytiqueConfigService.saveConfig(mapConfigurationAnalytiqueUiToDto(next)),
        "Impossible d'enregistrer la configuration analytique.",
      ),
    );
    setConfig(saved);
    return saved;
  }, []);

  const resetConfig = useCallback(() => {
    const reset: AnalytiqueConfig = { ...DEFAULT_CONFIG };
    setConfig(reset);
    return reset;
  }, []);

  return { config, setConfig, loading, error, usingCache, reload: load, saveConfig, resetConfig };
}

'use client';

import { useCallback } from 'react';
import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapMethodeCalculCoutDtoToUi, mapMethodeCalculCoutUiToDto } from '@/lib/analytique/analytique-mappers';
import type { MethodeCalculCoût } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingMethodesCalculCoutService } from '@/src/lib2/services/AccountingMethodesCalculCoutService';

export function useMethodesCalculCoutApi() {
  const { items, setItems, loading, error, usingCache, reload, save } =
    useServerList<MethodeCalculCoût>({
      cacheKey: CA_CACHE_KEYS.METHODES_CALCUL,
      fetchList: async () =>
        unwrapApiData(
          await AccountingMethodesCalculCoutService.getAllMethodes(),
          "Impossible de charger les méthodes de calcul.",
        ).map(mapMethodeCalculCoutDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapMethodeCalculCoutUiToDto(item);
        const response = isUpdate
          ? await AccountingMethodesCalculCoutService.updateMethode(item.id, dto)
          : await AccountingMethodesCalculCoutService.createMethode({ ...dto, id: undefined });
        return mapMethodeCalculCoutDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la méthode de calcul."));
      },
      labels: {
        loadFailure: "Impossible de charger les méthodes de calcul.",
        saveFailure: "Impossible d'enregistrer la méthode de calcul.",
        created: "Méthode créée",
        updated: "Méthode mise à jour",
      },
    });

  /** Un plan n'a qu'une méthode active : le serveur archive l'ancienne, l'écran fait de même. */
  const saveMethode = useCallback(
    async (item: MethodeCalculCoût) => {
      const saved = await save(item);
      if (saved.statut === 'ACTIF') {
        setItems((prev) =>
          prev.map((m) =>
            m.planAnalytiqueId === saved.planAnalytiqueId && m.id !== saved.id
              ? { ...m, statut: 'ARCHIVE' as const }
              : m,
          ),
        );
      }
      return saved;
    },
    [save, setItems],
  );

  return {
    methodes: items,
    loading,
    error,
    usingCache,
    reload,
    saveMethode,
  };
}

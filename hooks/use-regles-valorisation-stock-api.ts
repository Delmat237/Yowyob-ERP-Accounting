'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapRegleValorisationStockDtoToUi, mapRegleValorisationStockUiToDto } from '@/lib/analytique/analytique-mappers';
import type { RegleValorisationStock } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingReglesValorisationStockService } from '@/src/lib2/services/AccountingReglesValorisationStockService';

export function useReglesValorisationStockApi() {
  const { items, loading, error, usingCache, reload, save } =
    useServerList<RegleValorisationStock>({
      cacheKey: CA_CACHE_KEYS.REGLES_VALORISATION,
      fetchList: async () =>
        unwrapApiData(
          await AccountingReglesValorisationStockService.getAllRegles(),
          "Impossible de charger les règles de valorisation.",
        ).map(mapRegleValorisationStockDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapRegleValorisationStockUiToDto(item);
        const response = isUpdate
          ? await AccountingReglesValorisationStockService.updateRegle(item.id, dto)
          : await AccountingReglesValorisationStockService.createRegle({ ...dto, id: undefined });
        return mapRegleValorisationStockDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la règle de valorisation."));
      },
      labels: {
        loadFailure: "Impossible de charger les règles de valorisation.",
        saveFailure: "Impossible d'enregistrer la règle de valorisation.",
        created: "Règle créée",
        updated: "Règle mise à jour",
      },
    });

  return {
    regles: items,
    loading,
    error,
    usingCache,
    reload,
    saveRegle: save,
  };
}

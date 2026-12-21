'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapRegleIncorporationDtoToUi, mapRegleIncorporationUiToDto } from '@/lib/analytique/analytique-mappers';
import type { RegleIncorporation } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingReglesIncorporationService } from '@/src/lib2/services/AccountingReglesIncorporationService';

export function useIncorporationsApi() {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<RegleIncorporation>({
      cacheKey: CA_CACHE_KEYS.REGLES_INCORPORATION,
      fetchList: async () =>
        unwrapApiData(
          await AccountingReglesIncorporationService.getAllRegles(),
          "Impossible de charger les règles d'incorporation.",
        ).map(mapRegleIncorporationDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapRegleIncorporationUiToDto(item);
        const response = isUpdate
          ? await AccountingReglesIncorporationService.updateRegle(item.id, dto)
          : await AccountingReglesIncorporationService.createRegle({ ...dto, id: undefined });
        return mapRegleIncorporationDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la règle d'incorporation."));
      },
      deleteItem: (id) => AccountingReglesIncorporationService.deleteRegle(id),
      labels: {
        loadFailure: "Impossible de charger les règles d'incorporation.",
        saveFailure: "Impossible d'enregistrer la règle d'incorporation.",
        deleteFailure: "Suppression impossible.",
        deleted: "Règle supprimée",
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
    removeRegle: remove,
  };
}

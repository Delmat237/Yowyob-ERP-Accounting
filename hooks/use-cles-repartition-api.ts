'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapCleRepartitionDtoToUi, mapCleRepartitionUiToDto } from '@/lib/analytique/analytique-mappers';
import type { CleRepartitionUi } from '@/lib/analytique/cle-repartition';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingClesRepartitionService } from '@/src/lib2/services/AccountingClesRepartitionService';

export function useClesRepartitionApi() {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<CleRepartitionUi>({
      cacheKey: CA_CACHE_KEYS.CLES_REPARTITION,
      fetchList: async () =>
        unwrapApiData(
          await AccountingClesRepartitionService.getAllCles(),
          "Impossible de charger les clés de répartition.",
        ).map(mapCleRepartitionDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapCleRepartitionUiToDto(item);
        const response = isUpdate
          ? await AccountingClesRepartitionService.updateCle(item.id, dto)
          : await AccountingClesRepartitionService.createCle({ ...dto, id: undefined });
        return mapCleRepartitionDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la clé de répartition."));
      },
      deleteItem: (id) => AccountingClesRepartitionService.deleteCle(id),
      sort: (a, b) => a.code.localeCompare(b.code, 'fr'),
      labels: {
        loadFailure: "Impossible de charger les clés de répartition.",
        saveFailure: "Impossible d'enregistrer la clé de répartition.",
        deleteFailure: "Suppression impossible.",
        deleted: "Clé de répartition supprimée",
        created: "Clé de répartition créée",
        updated: "Clé de répartition mise à jour",
      },
    });

  return {
    cles: items,
    loading,
    error,
    usingCache,
    reload,
    saveCle: save,
    deleteCle: remove,
  };
}

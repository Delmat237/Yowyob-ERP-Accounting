'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapUniteDtoToUi, mapUniteUiToDto } from '@/lib/analytique/analytique-mappers';
import type { UniteOeuvre } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingUnitesOeuvreService } from '@/src/lib2/services/AccountingUnitesOeuvreService';

export function useUnitesOeuvreApi() {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<UniteOeuvre>({
      cacheKey: CA_CACHE_KEYS.UNITES_OEUVRE,
      fetchList: async () =>
        unwrapApiData(
          await AccountingUnitesOeuvreService.getAllUnites(),
          "Impossible de charger les unités d'œuvre.",
        ).map(mapUniteDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapUniteUiToDto(item);
        const response = isUpdate
          ? await AccountingUnitesOeuvreService.updateUnite(item.id, dto)
          : await AccountingUnitesOeuvreService.createUnite({ ...dto, id: undefined });
        return mapUniteDtoToUi(unwrapApiData(response, "Impossible d'enregistrer l'unité d'œuvre."));
      },
      deleteItem: (id) => AccountingUnitesOeuvreService.deleteUnite(id),
      sort: (a, b) => a.code.localeCompare(b.code, 'fr'),
      labels: {
        loadFailure: "Impossible de charger les unités d'œuvre.",
        saveFailure: "Impossible d'enregistrer l'unité d'œuvre.",
        deleteFailure: "Suppression impossible.",
        deleted: "Unité d'œuvre supprimée",
        created: "Unité d'œuvre créée",
        updated: "Unité d'œuvre mise à jour",
      },
    });

  return {
    unites: items,
    loading,
    error,
    usingCache,
    reload,
    saveUnite: save,
    deleteUnite: remove,
  };
}

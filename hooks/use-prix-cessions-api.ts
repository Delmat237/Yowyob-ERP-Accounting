'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapPrixCessionDtoToUi, mapPrixCessionUiToDto } from '@/lib/analytique/analytique-mappers';
import type { PrixCessionInterne } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingPrixCessionsService } from '@/src/lib2/services/AccountingPrixCessionsService';

export function usePrixCessionsApi() {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<PrixCessionInterne>({
      cacheKey: CA_CACHE_KEYS.PRIX_CESSIONS,
      fetchList: async () =>
        unwrapApiData(
          await AccountingPrixCessionsService.getAllPrixCessions(),
          "Impossible de charger les prix de cession.",
        ).map(mapPrixCessionDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapPrixCessionUiToDto(item);
        if (!dto.centreCedantId || !dto.centreBeneficiaireId || !dto.uniteId) {
          throw new Error("Choisissez le centre cédant, le centre bénéficiaire et l'unité d'œuvre.");
        }
        const response = isUpdate
          ? await AccountingPrixCessionsService.updatePrixCession(item.id, dto)
          : await AccountingPrixCessionsService.createPrixCession({ ...dto, id: undefined });
        return mapPrixCessionDtoToUi(unwrapApiData(response, "Impossible d'enregistrer le tarif."));
      },
      deleteItem: (id) => AccountingPrixCessionsService.deletePrixCession(id),
      labels: {
        loadFailure: "Impossible de charger les prix de cession.",
        saveFailure: "Impossible d'enregistrer le tarif.",
        deleteFailure: "Suppression impossible.",
        deleted: "Tarif supprimé",
        created: "Tarif créé",
        updated: "Tarif mis à jour",
      },
    });

  return {
    cessions: items,
    loading,
    error,
    usingCache,
    reload,
    saveCession: save,
    removeCession: remove,
  };
}

'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapFicheCoutStandardDtoToUi, mapFicheCoutStandardUiToDto } from '@/lib/analytique/analytique-mappers';
import type { FicheCoutStandard } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingFichesCoutStandardService } from '@/src/lib2/services/AccountingFichesCoutStandardService';

export function useCoutsStandardsApi(periodeRefId?: string) {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<FicheCoutStandard>({
      cacheKey: `${CA_CACHE_KEYS.FICHES_STANDARD}.${periodeRefId ?? 'toutes'}`,
      fetchList: async () =>
        unwrapApiData(
          await AccountingFichesCoutStandardService.getAllFichesCoutStandard(periodeRefId ? { periodeRefId } : undefined),
          "Impossible de charger les fiches de coût standard.",
        ).map(mapFicheCoutStandardDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapFicheCoutStandardUiToDto(item);
        if (!dto.periodeRefId) {
          throw new Error("Choisissez la période de référence de la fiche.");
        }
        const response = isUpdate
          ? await AccountingFichesCoutStandardService.updateFicheCoutStandard(item.id, dto)
          : await AccountingFichesCoutStandardService.createFicheCoutStandard({ ...dto, id: undefined });
        return mapFicheCoutStandardDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la fiche de coût standard."));
      },
      deleteItem: (id) => AccountingFichesCoutStandardService.deleteFicheCoutStandard(id),
      labels: {
        loadFailure: "Impossible de charger les fiches de coût standard.",
        saveFailure: "Impossible d'enregistrer la fiche de coût standard.",
        deleteFailure: "Suppression impossible.",
        deleted: "Fiche supprimée",
        created: "Fiche créée",
        updated: "Fiche mise à jour",
      },
    });

  return {
    fiches: items,
    loading,
    error,
    usingCache,
    reload,
    saveFiche: save,
    removeFiche: remove,
  };
}

'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapCoutProduitDtoToUi, mapCoutProduitUiToDto } from '@/lib/analytique/analytique-mappers';
import type { CoutProduit } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingCoutsProduitsService } from '@/src/lib2/services/AccountingCoutsProduitsService';

export function useCoutsProduitsApi(periodeId?: string) {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<CoutProduit>({
      cacheKey: `${CA_CACHE_KEYS.COUTS_PRODUITS}.${periodeId ?? 'toutes'}`,
      fetchList: async () =>
        unwrapApiData(
          await AccountingCoutsProduitsService.getAllCoutsProduits(periodeId ? { periodeId } : undefined),
          "Impossible de charger les coûts des produits.",
        ).map(mapCoutProduitDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapCoutProduitUiToDto(item);
        if (!dto.periodeId) {
          throw new Error("Choisissez la période du coût.");
        }
        const response = isUpdate
          ? await AccountingCoutsProduitsService.updateCoutProduit(item.id, dto)
          : await AccountingCoutsProduitsService.createCoutProduit({ ...dto, id: undefined });
        return mapCoutProduitDtoToUi(unwrapApiData(response, "Impossible d'enregistrer le coût du produit."));
      },
      deleteItem: (id) => AccountingCoutsProduitsService.deleteCoutProduit(id),
      labels: {
        loadFailure: "Impossible de charger les coûts des produits.",
        saveFailure: "Impossible d'enregistrer le coût du produit.",
        deleteFailure: "Suppression impossible.",
        deleted: "Coût du produit supprimé",
        created: "Coût du produit enregistré",
        updated: "Coût du produit mis à jour",
      },
    });

  return {
    produits: items,
    loading,
    error,
    usingCache,
    reload,
    saveProduit: save,
    removeProduit: remove,
  };
}

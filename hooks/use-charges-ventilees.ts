'use client';

import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapChargeVentileeDtoToUi, mapChargeVentileeUiToDto } from '@/lib/analytique/analytique-mappers';
import type { ChargeVentilee } from '@/lib/analytique/types';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { useServerList } from '@/hooks/use-server-list';
import { AccountingChargesVentileesService } from '@/src/lib2/services/AccountingChargesVentileesService';

export function useChargesVentilees() {
  const { items, loading, error, usingCache, reload, save, remove } =
    useServerList<ChargeVentilee>({
      cacheKey: CA_CACHE_KEYS.CHARGES_VENTILEES,
      fetchList: async () =>
        unwrapApiData(
          await AccountingChargesVentileesService.getAllCharges(),
          "Impossible de charger les charges ventilées.",
        ).map(mapChargeVentileeDtoToUi),
      saveItem: async (item, isUpdate) => {
        const dto = mapChargeVentileeUiToDto(item);
        if (!dto.periodeId) {
          throw new Error("Choisissez la période de la charge.");
        }
        const response = isUpdate
          ? await AccountingChargesVentileesService.updateCharge(item.id, dto)
          : await AccountingChargesVentileesService.createCharge({ ...dto, id: undefined });
        return mapChargeVentileeDtoToUi(unwrapApiData(response, "Impossible d'enregistrer la ventilation."));
      },
      deleteItem: (id) => AccountingChargesVentileesService.deleteCharge(id),
      labels: {
        loadFailure: "Impossible de charger les charges ventilées.",
        saveFailure: "Impossible d'enregistrer la ventilation.",
        deleteFailure: "Suppression impossible.",
        deleted: "Ventilation supprimée",
        created: "Ventilation créée",
        updated: "Ventilation mise à jour",
      },
    });

  return {
    charges: items,
    loading,
    error,
    usingCache,
    reload,
    saveCharge: save,
    removeCharge: remove,
  };
}

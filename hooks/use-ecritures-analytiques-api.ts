'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { apiErrorMessage } from '@/lib/analytique/api-error';
import { mapEcritureDtoToUi, mapEcritureUiToDto } from '@/lib/analytique/analytique-mappers';
import type { EcritureAnalytique, StatutEcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import { buildLignesImputation } from '@/lib/analytique/ecriture-lignes';
import { createEcritureAnalytique as createEcritureHorsLigne } from '@/lib/analytique/ecritures-analytiques-store';
import type { EcritureAnalytiqueFormData } from '@/components/analytique/ecriture-analytique-form';
import { importDepuisCG } from '@/lib/analytique/import-cg-api';
import { CA_CACHE_KEYS } from '@/lib/offline/cache-keys';
import { isClientOffline } from '@/lib/offline/network-status';
import { useServerList } from '@/hooks/use-server-list';
import type { ImportCgRequestDto } from '@/src/lib2/models/ImportCgRequestDto';
import { AccountingEcrituresAnalytiquesService } from '@/src/lib2/services/AccountingEcrituresAnalytiquesService';

function parDateDecroissante(a: EcritureAnalytique, b: EcritureAnalytique): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

export function useEcrituresAnalytiquesApi() {
  const {
    items: ecritures,
    setItems: setEcritures,
    loading,
    error,
    usingCache,
    reload,
  } = useServerList<EcritureAnalytique>({
    cacheKey: CA_CACHE_KEYS.ECRITURES,
    fetchList: async () =>
      unwrapApiData(
        await AccountingEcrituresAnalytiquesService.getAllEcritures(),
        'Impossible de charger les écritures analytiques.',
      ).map(mapEcritureDtoToUi),
    sort: parDateDecroissante,
    labels: { loadFailure: 'Impossible de charger les écritures analytiques.' },
  });

  const replace = useCallback(
    (saved: EcritureAnalytique) =>
      setEcritures((prev) =>
        prev.map((e) => (e.id === saved.id ? saved : e)).sort(parDateDecroissante),
      ),
    [setEcritures],
  );

  const listByStatut = useCallback(
    (statut: StatutEcritureAnalytique) => ecritures.filter((e) => e.statut === statut),
    [ecritures],
  );

  const createEcriture = useCallback(
    async (data: EcritureAnalytiqueFormData & { origine?: 'MANUELLE' | 'IMPORT_CG' }) => {
      const payload = {
        ...data,
        lignes: buildLignesImputation(data),
        origine: data.origine ?? 'MANUELLE',
      };

      if (isClientOffline()) {
        const attente = createEcritureHorsLigne(payload);
        setEcritures((prev) => [attente, ...prev].sort(parDateDecroissante));
        toast.success('Écriture gardée sur cet appareil', {
          description: 'Elle sera envoyée au serveur au retour de la connexion.',
        });
        return;
      }

      const saved = mapEcritureDtoToUi(
        unwrapApiData(
          await AccountingEcrituresAnalytiquesService.createEcriture(mapEcritureUiToDto(payload)),
          "Impossible d'enregistrer l'écriture analytique.",
        ),
      );
      setEcritures((prev) => [saved, ...prev].sort(parDateDecroissante));
      toast.success('Écriture enregistrée en brouillon', {
        description: 'Validez-la depuis la section Validation des écritures analytiques.',
      });
    },
    [setEcritures],
  );

  const validateEcriture = useCallback(
    async (id: string) => {
      try {
        replace(
          mapEcritureDtoToUi(
            unwrapApiData(
              await AccountingEcrituresAnalytiquesService.validerEcriture(id),
              "Impossible de valider l'écriture analytique.",
            ),
          ),
        );
        toast.success('Écriture analytique validée');
      } catch (err: unknown) {
        toast.error(apiErrorMessage(err, "Impossible de valider l'écriture analytique."));
        throw err;
      }
    },
    [replace],
  );

  const rejectEcriture = useCallback(
    async (id: string, reason: string) => {
      try {
        replace(
          mapEcritureDtoToUi(
            unwrapApiData(
              await AccountingEcrituresAnalytiquesService.rejeterEcriture(id, { raison: reason }),
              "Impossible de rejeter l'écriture analytique.",
            ),
          ),
        );
        toast.success('Écriture rejetée');
      } catch (err: unknown) {
        toast.error(apiErrorMessage(err, "Impossible de rejeter l'écriture analytique."));
        throw err;
      }
    },
    [replace],
  );

  const importCg = useCallback(
    async (options?: ImportCgRequestDto) => {
      const result = await importDepuisCG(options);
      await reload();
      return result;
    },
    [reload],
  );

  return {
    ecritures,
    loading,
    error,
    usingCache,
    reload,
    listByStatut,
    createEcriture,
    validateEcriture,
    rejectEcriture,
    importCg,
  };
}

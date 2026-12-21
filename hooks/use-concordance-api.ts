'use client';

import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { apiErrorMessage } from '@/lib/analytique/api-error';
import { mergeConcordanceApiWithLocal } from '@/lib/analytique/concordance-api-merge';
import {
  buildLignesAutoFromCharges,
  computeConcordance,
  mergeLignesConcordance,
} from '@/lib/analytique/concordance-calculs';
import {
  mapLigneConcordanceDtoToUi,
  mapLignesConcordanceUiToDto,
} from '@/lib/analytique/analytique-mappers';
import type { LigneConcordance } from '@/lib/analytique/types';
import { useChargesVentilees } from '@/hooks/use-charges-ventilees';
import { useConcordancePeriode } from '@/hooks/use-concordance-periode';
import { useCoutsProduitsApi } from '@/hooks/use-couts-produits-api';
import { useEcrituresAnalytiquesApi } from '@/hooks/use-ecritures-analytiques-api';
import { usePeriodeSelectionnee } from '@/hooks/use-periode-selectionnee';
import { usePeriodesAnalytiquesAlignees } from '@/hooks/use-periodes-analytiques-alignees';
import { AccountingConcordanceService } from '@/src/lib2/services/AccountingConcordanceService';

export function useConcordanceApi() {
  const { periodes, periodesCG, loading: periodesLoading, error: periodesError } =
    usePeriodesAnalytiquesAlignees();
  const { ecritures, loading: ecrituresLoading, error: ecrituresError } =
    useEcrituresAnalytiquesApi();
  const { charges, loading: chargesLoading, error: chargesError } = useChargesVentilees();
  const { periodeId, setPeriodeId, selectedPeriode } = usePeriodeSelectionnee(periodes);
  const { produits, error: produitsError } = useCoutsProduitsApi(periodeId || undefined);
  const {
    calcul,
    setCalcul,
    lignesManuelles,
    setLignesManuelles,
    error: concordanceError,
    reload,
  } = useConcordancePeriode(periodeId);

  const lignes = useMemo(() => {
    if (calcul?.lignes) return calcul.lignes.map(mapLigneConcordanceDtoToUi);
    return mergeLignesConcordance(lignesManuelles, buildLignesAutoFromCharges(charges, periodeId));
  }, [calcul, lignesManuelles, charges, periodeId]);

  const concordance = useMemo(
    () =>
      mergeConcordanceApiWithLocal(
        computeConcordance({
          periode: selectedPeriode,
          periodesCG,
          charges,
          ecritures,
          produits,
          lignes,
          periodeId,
        }),
        calcul,
      ),
    [selectedPeriode, periodesCG, charges, ecritures, produits, lignes, periodeId, calcul],
  );

  const saveLignes = useCallback(
    async (next: LigneConcordance[]) => {
      try {
        const saved = unwrapApiData(
          await AccountingConcordanceService.replaceLignes(
            periodeId,
            mapLignesConcordanceUiToDto(next),
          ),
          "Impossible d'enregistrer les lignes de concordance.",
        );
        setLignesManuelles(saved.map(mapLigneConcordanceDtoToUi));
        setCalcul(
          unwrapApiData(
            await AccountingConcordanceService.getCalcul(periodeId),
            'Impossible de recalculer la concordance.',
          ),
        );
        toast.success('Lignes de concordance enregistrées');
      } catch (err: unknown) {
        toast.error(apiErrorMessage(err, "Impossible d'enregistrer les lignes de concordance."));
        throw err;
      }
    },
    [periodeId, setCalcul, setLignesManuelles],
  );

  return {
    periodes,
    periodeId,
    setPeriodeId,
    selectedPeriode,
    ecritures,
    charges,
    produits,
    lignes,
    lignesManuelles,
    saveLignes,
    concordance,
    /** Faux tant que le serveur n'a pas donné les totaux de la comptabilité générale. */
    totauxCGDisponibles: calcul !== null,
    loading: periodesLoading || ecrituresLoading || chargesLoading,
    error: periodesError ?? ecrituresError ?? chargesError ?? produitsError ?? concordanceError,
    reloadConcordance: reload,
  };
}

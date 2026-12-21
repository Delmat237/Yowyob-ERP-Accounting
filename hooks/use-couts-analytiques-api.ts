'use client';

import { useMemo } from 'react';
import { useCentresAnalyseApi } from '@/hooks/use-centres-analyse-api';
import { useCoutsProduitsApi } from '@/hooks/use-couts-produits-api';
import { useEcrituresAnalytiquesApi } from '@/hooks/use-ecritures-analytiques-api';
import { useMethodesCalculCoutApi } from '@/hooks/use-methodes-calcul-cout-api';
import { usePeriodeSelectionnee } from '@/hooks/use-periode-selectionnee';
import { usePeriodesAnalytiquesAlignees } from '@/hooks/use-periodes-analytiques-alignees';
import {
  buildImputationRationnelleRows,
  buildProduitDirectCostingData,
} from '@/lib/analytique/couts-calculs';
import { listImputationRows } from '@/lib/analytique/methodes-couts-store';

export function useCoutsAnalytiquesApi() {
  const { periodes, loading: periodesLoading, error: periodesError } =
    usePeriodesAnalytiquesAlignees();
  const { centres, loading: centresLoading, error: centresError } = useCentresAnalyseApi();
  const { ecritures, loading: ecrituresLoading, error: ecrituresError } =
    useEcrituresAnalytiquesApi();
  const { methodes, error: methodesError } = useMethodesCalculCoutApi();

  const { periodeId, setPeriodeId } = usePeriodeSelectionnee(periodes);

  const {
    produits: tousProduits,
    loading: produitsLoading,
    error: produitsError,
    saveProduit,
    removeProduit,
  } = useCoutsProduitsApi(periodeId || undefined);

  /** Un coût déplacé vers une autre période à l'enregistrement quitte la liste affichée. */
  const produits = useMemo(
    () => tousProduits.filter((p) => p.periodeId === periodeId),
    [tousProduits, periodeId],
  );
  const produitsDirectCosting = useMemo(() => buildProduitDirectCostingData(produits), [produits]);

  const activitesNormales = useMemo(
    () =>
      methodes.find((m) => m.statut === 'ACTIF' && m.methode === 'IMPUTATION_RATIONNELLE')
        ?.activitesNormales ?? [],
    [methodes],
  );

  const imputationRows = useMemo(
    () =>
      buildImputationRationnelleRows(
        centres,
        ecritures,
        periodeId,
        activitesNormales,
        listImputationRows(periodeId),
      ),
    [centres, ecritures, periodeId, activitesNormales],
  );

  return {
    periodes,
    periodeId,
    setPeriodeId,
    produits,
    saveProduit,
    removeProduit,
    produitsDirectCosting,
    imputationRows,
    loading: periodesLoading || centresLoading || ecrituresLoading || produitsLoading,
    error: periodesError ?? centresError ?? ecrituresError ?? produitsError ?? methodesError,
  };
}

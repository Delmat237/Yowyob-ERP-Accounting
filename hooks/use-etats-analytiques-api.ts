'use client';

import { useMemo } from 'react';
import { useCentresAnalyseApi } from '@/hooks/use-centres-analyse-api';
import { useConcordanceApi } from '@/hooks/use-concordance-api';
import { buildRepartitionCentres } from '@/lib/analytique/analytique-aggregations';
import {
  buildProduitDirectCostingData,
  computeTotauxDirectCosting,
} from '@/lib/analytique/couts-calculs';

export function useEtatsAnalytiquesApi() {
  const {
    periodes,
    periodeId,
    setPeriodeId,
    selectedPeriode,
    ecritures,
    charges,
    produits: coutsProduits,
    lignes,
    concordance,
    totauxCGDisponibles,
    loading: concordanceLoading,
    error: concordanceError,
  } = useConcordanceApi();
  const { centres, loading: centresLoading, error: centresError } = useCentresAnalyseApi();

  const produits = useMemo(() => buildProduitDirectCostingData(coutsProduits), [coutsProduits]);
  const totaux = useMemo(() => computeTotauxDirectCosting(produits), [produits]);
  const repartition = useMemo(
    () => buildRepartitionCentres(ecritures, charges, centres, periodeId),
    [ecritures, charges, centres, periodeId],
  );

  return {
    periodes,
    periodeId,
    setPeriodeId,
    selectedPeriode,
    produits,
    totaux,
    repartition,
    lignesConcordance: lignes,
    concordance,
    totauxCGDisponibles,
    loading: concordanceLoading || centresLoading,
    error: concordanceError ?? centresError,
    ecrituresValideesCount: ecritures.filter(
      (e) => e.statut === 'VALIDEE' && e.exerciceAnalytiqueId === periodeId,
    ).length,
  };
}

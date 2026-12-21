'use client';

import { useMemo } from 'react';
import { useCoutsStandardsApi } from '@/hooks/use-couts-standards-api';
import { useCoutsProduitsApi } from '@/hooks/use-couts-produits-api';
import { buildEcartsFromApiData } from '@/lib/analytique/couts-pretablis-calculs';

export function useCoutsPreetablisApi(periodeRefId?: string) {
  const { fiches, loading: loadingFiches, error: errorFiches } = useCoutsStandardsApi(periodeRefId);
  const { produits, loading: loadingProduits, error: errorProduits } =
    useCoutsProduitsApi(periodeRefId);

  const ecarts = useMemo(() => buildEcartsFromApiData(fiches, produits), [fiches, produits]);

  return {
    ecarts,
    loading: loadingFiches || loadingProduits,
    error: errorFiches ?? errorProduits,
  };
}

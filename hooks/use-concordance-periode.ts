'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { apiErrorMessage } from '@/lib/analytique/api-error';
import { isConcordancePeriodeApiReady } from '@/lib/analytique/concordance-api-merge';
import { mapLigneConcordanceDtoToUi } from '@/lib/analytique/analytique-mappers';
import type { LigneConcordance } from '@/lib/analytique/types';
import { AccountingConcordanceService } from '@/src/lib2/services/AccountingConcordanceService';
import type { ConcordanceCalculDto } from '@/src/lib2/models/ConcordanceCalculDto';

/** Concordance d'une période telle que le serveur la calcule. `calcul` est nul s'il ne répond pas. */
export function useConcordancePeriode(periodeId: string) {
  const [calcul, setCalcul] = useState<ConcordanceCalculDto | null>(null);
  const [lignesManuelles, setLignesManuelles] = useState<LigneConcordance[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    const request = ++requestRef.current;
    setCalcul(null);
    setLignesManuelles([]);
    setError(null);
    if (!isConcordancePeriodeApiReady(periodeId)) return;
    try {
      const data = unwrapApiData(
        await AccountingConcordanceService.getPeriode(periodeId),
        'Impossible de charger la concordance.',
      );
      if (request !== requestRef.current) return;
      setLignesManuelles(
        (data.lignesManuelles ?? data.calcul?.lignesManuelles ?? []).map(mapLigneConcordanceDtoToUi),
      );
      setCalcul(data.calcul ?? null);
    } catch (err: unknown) {
      if (request !== requestRef.current) return;
      setError(apiErrorMessage(err, 'Impossible de charger la concordance.'));
    }
  }, [periodeId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { calcul, setCalcul, lignesManuelles, setLignesManuelles, error, reload };
}

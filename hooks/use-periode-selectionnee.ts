'use client';

import { useEffect, useState } from 'react';
import type { PeriodeAnalytique } from '@/lib/analytique/types';

/** Période choisie à l'écran. Départ : la période en cours, sinon la première encore ouverte. */
export function usePeriodeSelectionnee(periodes: PeriodeAnalytique[]) {
  const [periodeId, setPeriodeId] = useState('');

  useEffect(() => {
    if (periodes.length === 0 || periodeId) return;
    const depart =
      periodes.find((p) => p.statut === 'EN_COURS') ??
      periodes.find((p) => p.statut === 'OUVERT') ??
      periodes[0];
    setPeriodeId(depart.id);
  }, [periodes, periodeId]);

  return { periodeId, setPeriodeId, selectedPeriode: periodes.find((p) => p.id === periodeId) };
}

import type { LigneImputationRationnelle } from '@/lib/analytique/couts-calculs';

/**
 * Saisies de travail gardées sur cet appareil : le serveur n'a pas encore de place pour elles, et les
 * écrans qui les utilisent le disent. Tout le reste de l'analytique est enregistré côté serveur.
 */
export interface MouvementStock {
  id: string;
  date: string;
  libelle: string;
  type: 'ENTREE' | 'SORTIE';
  quantite: number;
  prixUnitaire: number;
}

const KEYS = {
  imputation: 'ksm.analytique.imputation-rationnelle.v2',
  mouvements: 'ksm.analytique.mouvements-stock.v2',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // stockage plein ou bloqué : la saisie reste à l'écran
  }
}

type ImputationParPeriode = Record<string, LigneImputationRationnelle[]>;

export function listImputationRows(periodeId: string): LigneImputationRationnelle[] {
  return readJson<ImputationParPeriode>(KEYS.imputation, {})[periodeId] ?? [];
}

export function saveImputationRows(periodeId: string, rows: LigneImputationRationnelle[]): void {
  writeJson(KEYS.imputation, {
    ...readJson<ImputationParPeriode>(KEYS.imputation, {}),
    [periodeId]: rows,
  });
}

export function listMouvementsStockMap(): Record<string, MouvementStock[]> {
  return readJson(KEYS.mouvements, {});
}

export function saveMouvementsStockMap(map: Record<string, MouvementStock[]>): void {
  writeJson(KEYS.mouvements, map);
}

import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import type { ActiviteNormale, CentreAnalyse, CoutProduit } from '@/lib/analytique/types';
import { aggregateMontantsParCentreEcritures } from '@/lib/analytique/analytique-aggregations';

/** `undefined` = montant non renseigné. Rien n'est estimé à la place de l'utilisateur. */
export interface ProduitDirectCosting {
  id: string;
  produit: string;
  produitCode: string;
  CA?: number;
  CV?: number;
  CFspec?: number;
  coutRevient: number;
}

export interface TotauxDirectCosting {
  CA?: number;
  CV?: number;
  CFspec?: number;
  /** Marge sur coûts variables : CA − charges variables. */
  MCV?: number;
  /** Part des coûts de revient qui n'est ni variable ni propre à un produit. */
  CFcommunes?: number;
  /** CA − coût de revient. */
  resultat?: number;
}

export interface LigneImputationRationnelle {
  centreId: string;
  centre: string;
  unite: string;
  actNormale?: number;
  actReelle?: number;
  chFixes: number;
}

export function moins(a?: number, ...others: (number | undefined)[]): number | undefined {
  if (a === undefined) return undefined;
  let result = a;
  for (const value of others) {
    if (value === undefined) return undefined;
    result -= value;
  }
  return result;
}

/** Total d'une colonne, ou `undefined` s'il manque une valeur : un total partiel serait trompeur. */
export function totalSiComplet(values: (number | undefined)[]): number | undefined {
  if (values.length === 0) return undefined;
  let total = 0;
  for (const value of values) {
    if (value === undefined) return undefined;
    total += value;
  }
  return total;
}

export function buildProduitDirectCostingData(produits: CoutProduit[]): ProduitDirectCosting[] {
  return produits.map((p) => ({
    id: p.id,
    produit: p.produitLibelle,
    produitCode: p.produitCode,
    CA: p.chiffreAffaires,
    CV: p.chargesVariables,
    CFspec: p.chargesFixesSpecifiques,
    coutRevient: p.coutRevient,
  }));
}

export function computeTotauxDirectCosting(rows: ProduitDirectCosting[]): TotauxDirectCosting {
  const CA = totalSiComplet(rows.map((r) => r.CA));
  const CV = totalSiComplet(rows.map((r) => r.CV));
  const CFspec = totalSiComplet(rows.map((r) => r.CFspec));
  const revient = totalSiComplet(rows.map((r) => r.coutRevient));
  return {
    CA,
    CV,
    CFspec,
    MCV: moins(CA, CV),
    CFcommunes: moins(revient, CV, CFspec),
    resultat: moins(CA, revient),
  };
}

/** Somme des résultats par produit de la période, si tous les chiffres d'affaires sont saisis. */
export function computeResultatProduits(
  produits: CoutProduit[],
  periodeId: string,
): number | undefined {
  return totalSiComplet(
    produits
      .filter((p) => p.periodeId === periodeId)
      .map((p) => moins(p.chiffreAffaires, p.coutRevient)),
  );
}

export function buildImputationRationnelleRows(
  centres: CentreAnalyse[],
  ecritures: EcritureAnalytique[],
  periodeId: string,
  activitesNormales: ActiviteNormale[],
  saved: LigneImputationRationnelle[],
): LigneImputationRationnelle[] {
  const montantsCentre = aggregateMontantsParCentreEcritures(ecritures, periodeId);

  return centres
    .filter((c) => c.actif)
    .map((centre) => {
      const savedRow = saved.find((r) => r.centreId === centre.id);
      const normale = activitesNormales.find((a) => a.centreId === centre.id);
      return {
        centreId: centre.id,
        centre: centre.libelle,
        unite: normale?.unite || centre.uniteOeuvre || 'UO',
        actNormale: savedRow?.actNormale ?? (normale?.activiteNormale || undefined),
        actReelle: savedRow?.actReelle,
        chFixes: savedRow?.chFixes ?? Math.round(montantsCentre[centre.id] ?? 0),
      };
    });
}

export function computeImputationRow(row: LigneImputationRationnelle) {
  if (!row.actNormale || row.actReelle === undefined) {
    return { ...row, coeff: undefined, cfImputees: undefined, diff: undefined };
  }
  const coeff = row.actReelle / row.actNormale;
  const cfImputees = row.chFixes * coeff;
  return { ...row, coeff, cfImputees, diff: row.chFixes - cfImputees };
}

import type { CleRepartitionUi } from '@/lib/analytique/cle-repartition';
import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import type { CentreAnalyse, ChargeVentilee } from '@/lib/analytique/types';

/** Une nature de charge et sa part dans chaque centre. */
export interface LignePrimaire {
  cle: string;
  libelle: string;
  total: number;
  parCentre: Record<string, number>;
}

export interface TransfertAuxiliaire {
  centreId: string;
  montant: number;
  cleId?: string;
  parCentre: Record<string, number>;
}

function ajouter(lignes: Map<string, LignePrimaire>, cle: string, libelle: string, centreId: string, montant: number) {
  const ligne = lignes.get(cle) ?? { cle, libelle, total: 0, parCentre: {} };
  ligne.total += montant;
  ligne.parCentre[centreId] = (ligne.parCentre[centreId] ?? 0) + montant;
  lignes.set(cle, ligne);
}

/**
 * Répartition primaire de la période : charges ventilées incorporables et écritures validées, par
 * nature. Une charge pas encore ventilée à 100 % ne compte que pour sa part ventilée.
 */
export function repartitionPrimaire(
  charges: ChargeVentilee[],
  ecritures: EcritureAnalytique[],
  periodeId: string,
  libelleCompteCG: (noCompte: string) => string,
  libelleNature: (natureId: string) => string,
): LignePrimaire[] {
  const lignes = new Map<string, LignePrimaire>();
  for (const c of charges) {
    if (c.periodeId !== periodeId || !c.incorporable) continue;
    for (const v of c.ventilations) {
      ajouter(lignes, `cg-${c.compteCG}`, libelleCompteCG(c.compteCG), v.centreId, (c.montantTotal * v.pourcentage) / 100);
    }
  }
  for (const e of ecritures) {
    if (e.statut !== 'VALIDEE' || e.exerciceAnalytiqueId !== periodeId) continue;
    for (const l of e.lignes) {
      ajouter(lignes, `ca-${e.natureChargeId}`, libelleNature(e.natureChargeId), l.centreId, l.montant);
    }
  }
  return [...lignes.values()].sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr', { numeric: true }));
}

export function totauxParCentre(lignes: { parCentre: Record<string, number> }[]): Record<string, number> {
  const totaux: Record<string, number> = {};
  for (const ligne of lignes) {
    for (const [centreId, montant] of Object.entries(ligne.parCentre)) {
      totaux[centreId] = (totaux[centreId] ?? 0) + montant;
    }
  }
  return totaux;
}

export function estAuxiliaire(centre: CentreAnalyse): boolean {
  return centre.nature === 'CENTRE_AUXILIAIRE';
}

/** Clés utilisables pour vider un auxiliaire : fixes, à 100 %, et uniquement vers des centres principaux. */
export function clesVersPrincipaux(cles: CleRepartitionUi[], centres: CentreAnalyse[]): CleRepartitionUi[] {
  const principaux = new Set(centres.filter((c) => !estAuxiliaire(c)).map((c) => c.id));
  return cles.filter(
    (cle) =>
      cle.actif &&
      cle.type === 'FIXE' &&
      cle.lignes.length > 0 &&
      cle.lignes.every((l) => principaux.has(l.centreId)) &&
      Math.abs(cle.lignes.reduce((s, l) => s + l.pourcentage, 0) - 100) < 0.01,
  );
}

/** Répartition secondaire : le total de chaque auxiliaire part vers les principaux selon la clé choisie. */
export function repartitionSecondaire(
  totauxPrimaires: Record<string, number>,
  centres: CentreAnalyse[],
  cles: CleRepartitionUi[],
  choix: Record<string, string>,
): TransfertAuxiliaire[] {
  return centres
    .filter((c) => estAuxiliaire(c) && Math.abs(totauxPrimaires[c.id] ?? 0) > 0.005)
    .map((c) => {
      const montant = totauxPrimaires[c.id];
      const cle = cles.find((x) => x.id === choix[c.id]);
      const parCentre: Record<string, number> = {};
      for (const l of cle?.lignes ?? []) {
        parCentre[l.centreId] = (parCentre[l.centreId] ?? 0) + (montant * l.pourcentage) / 100;
      }
      return { centreId: c.id, montant, cleId: cle?.id, parCentre };
    });
}

import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import type { ChargeVentilee, CentreAnalyse } from '@/lib/analytique/types';
import type { BudgetDto } from '@/src/lib2/models/BudgetDto';

export interface RepartitionCentreRow {
  id: string;
  libelle: string;
  nature: string;
  uniteOeuvre: string;
  montant: number;
}

export function aggregateMontantsParCentreEcritures(
  ecritures: EcritureAnalytique[],
  periodeId: string,
): Record<string, number> {
  const parCentre: Record<string, number> = {};

  for (const e of ecritures.filter(
    (x) => x.statut === 'VALIDEE' && x.exerciceAnalytiqueId === periodeId,
  )) {
    if (e.lignes?.length) {
      // Montants signés : un virement entre centres retire au centre source ce qu'il ajoute à l'autre.
      for (const l of e.lignes) {
        parCentre[l.centreId] = (parCentre[l.centreId] ?? 0) + l.montant;
      }
    } else if (e.montant > 0 && e.centreDestinationId) {
      parCentre[e.centreDestinationId] =
        (parCentre[e.centreDestinationId] ?? 0) + e.montant;
    }
  }

  return parCentre;
}

export function aggregateMontantsParCentreCharges(
  charges: ChargeVentilee[],
  periodeId: string,
): Record<string, number> {
  const parCentre: Record<string, number> = {};

  for (const charge of charges.filter((cv) => cv.periodeId === periodeId && cv.incorporable)) {
    for (const v of charge.ventilations) {
      parCentre[v.centreId] =
        (parCentre[v.centreId] ?? 0) + (charge.montantTotal * v.pourcentage) / 100;
    }
  }

  return parCentre;
}

export function buildRepartitionCentres(
  ecritures: EcritureAnalytique[],
  charges: ChargeVentilee[],
  centres: CentreAnalyse[],
  periodeId: string,
): RepartitionCentreRow[] {
  const fromEcritures = aggregateMontantsParCentreEcritures(ecritures, periodeId);
  const fromCharges = aggregateMontantsParCentreCharges(charges, periodeId);
  const merged: Record<string, number> = { ...fromEcritures };

  for (const [centreId, montant] of Object.entries(fromCharges)) {
    merged[centreId] = (merged[centreId] ?? 0) + montant;
  }

  return centres
    .filter((c) => c.actif)
    .map((c) => ({
      id: c.id,
      libelle: c.libelle,
      nature: c.nature,
      uniteOeuvre: c.uniteOeuvre,
      montant: Math.round(merged[c.id] ?? 0),
    }))
    .filter((c) => c.montant !== 0);
}

/** Portée d'un contrôle : le centre imputé, le compte général de la nature, la période et l'exercice. */
export interface PorteeBudget {
  centreId: string;
  /** Compte de comptabilité générale reflété par la nature de charge (ex. 6061). */
  compteCG?: string;
  periodeId: string;
  exerciceId?: string;
}

export interface EnveloppeBudget {
  budget: BudgetDto;
  montantAlloue: number;
  montantConsomme: number;
  /** Vrai si l'enveloppe ne porte que sur le compte demandé, faux si elle couvre tout le centre. */
  limiteeAuCompte: boolean;
}

function memeCompte(noCompteBudget: string | undefined, compteCG: string | undefined): boolean {
  if (!noCompteBudget || !compteCG) return false;
  // 601000 désigne aussi 601100 ; on garde au moins deux chiffres pour que 60 ne devienne pas 6.
  const racine = noCompteBudget.slice(0, 2) + noCompteBudget.slice(2).replace(/0+$/, '');
  return compteCG.startsWith(racine);
}

function enveloppeDuBudget(b: BudgetDto, compteCG?: string): EnveloppeBudget | null {
  const lignes = b.compteLines ?? [];
  if (lignes.length > 0) {
    const ligne = lignes.find((l) => memeCompte(l.noCompte, compteCG));
    if (!ligne) return null;
    return {
      budget: b,
      montantAlloue: ligne.montantAlloue ?? 0,
      montantConsomme: ligne.montantConsomme ?? 0,
      limiteeAuCompte: true,
    };
  }
  if (b.noCompte && !memeCompte(b.noCompte, compteCG)) return null;
  return {
    budget: b,
    montantAlloue: b.montantAlloue ?? 0,
    montantConsomme: b.montantConsomme ?? 0,
    limiteeAuCompte: !!b.noCompte,
  };
}

/** Budget du centre pour cette période, la période l'emportant sur l'exercice entier. */
export function findEnveloppeBudget(
  budgets: BudgetDto[],
  portee: PorteeBudget,
): EnveloppeBudget | undefined {
  const duCentre = budgets.filter(
    (b) =>
      (b.axeIds ?? []).includes(portee.centreId) &&
      b.statut !== 'INACTIF' &&
      b.statut !== 'CLOTURE',
  );
  const candidats = [
    ...duCentre.filter((b) => b.periodeId === portee.periodeId),
    ...duCentre.filter((b) => !b.periodeId && !!b.exerciceId && b.exerciceId === portee.exerciceId),
  ];
  for (const b of candidats) {
    const enveloppe = enveloppeDuBudget(b, portee.compteCG);
    if (enveloppe && enveloppe.montantAlloue > 0) return enveloppe;
  }
  return undefined;
}

/** Total des écritures validées qui puisent dans l'enveloppe. */
export function computeConsommeEnveloppe(
  ecritures: EcritureAnalytique[],
  params: { centreIds: string[]; periodeIds: string[]; natureChargeId?: string },
): number {
  return ecritures
    .filter(
      (e) =>
        e.statut === 'VALIDEE' &&
        params.periodeIds.includes(e.exerciceAnalytiqueId) &&
        (!params.natureChargeId || e.natureChargeId === params.natureChargeId),
    )
    .flatMap((e) =>
      e.lignes?.length ? e.lignes : [{ centreId: e.centreDestinationId, montant: e.montant }],
    )
    .filter((l) => params.centreIds.includes(l.centreId))
    .reduce((sum, l) => sum + l.montant, 0);
}

export function sumEcrituresValidees(
  ecritures: EcritureAnalytique[],
  periodeId?: string,
): { count: number; montant: number } {
  const filtered = ecritures.filter((e) => {
    if (e.statut !== 'VALIDEE') return false;
    if (periodeId && e.exerciceAnalytiqueId !== periodeId) return false;
    return true;
  });

  return {
    count: filtered.length,
    montant: filtered.reduce((s, e) => s + e.montant, 0),
  };
}

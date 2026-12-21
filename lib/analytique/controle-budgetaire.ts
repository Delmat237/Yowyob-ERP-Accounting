import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import {
  computeConsommeEnveloppe,
  findEnveloppeBudget,
} from '@/lib/analytique/analytique-aggregations';
import type { BudgetDto } from '@/src/lib2/models/BudgetDto';

/** Seuil d'alerte budgétaire par défaut (%). */
export const SEUIL_ALERTE_BUDGET_DEFAUT = 80;

export interface ControleBudgetResult {
    alerte: boolean;
    depassement: boolean;
    tauxApres: number;
    budgetAlloue: number;
    consommeActuel: number;
    consommeApres: number;
    seuil: number;
    message: string;
}

export interface ControleBudgetContext {
    budgets: BudgetDto[];
    ecritures: EcritureAnalytique[];
}

let cachedContext: ControleBudgetContext | null = null;

export function setControleBudgetContext(ctx: ControleBudgetContext | null): void {
    cachedContext = ctx;
}

export interface ControleBudgetParams {
    centreDestinationId: string;
    natureChargeId: string;
    /** Compte général reflété par la nature : c'est lui que les budgets désignent. */
    compteCG?: string;
    periodeId: string;
    exerciceId?: string;
    /** Périodes de l'exercice, pour cumuler un budget annuel. */
    periodeIdsExercice: string[];
    montantAjoute: number;
    centreDestinationLibelle?: string;
    periodeLibelle?: string;
    natureChargeLibelle?: string;
}

/** Compare le montant saisi au budget du centre. `null` = rien à saisir ou aucun budget défini. */
export function controlerBudgetEcriture(
    params: ControleBudgetParams,
    context?: ControleBudgetContext,
): ControleBudgetResult | null {
    const ctx = context ?? cachedContext;
    if (!ctx || params.montantAjoute <= 0) return null;

    const enveloppe = findEnveloppeBudget(ctx.budgets, {
        centreId: params.centreDestinationId,
        compteCG: params.compteCG,
        periodeId: params.periodeId,
        exerciceId: params.exerciceId,
    });
    if (!enveloppe) return null;

    const { budget, montantAlloue, limiteeAuCompte } = enveloppe;
    const consommeEcritures = computeConsommeEnveloppe(ctx.ecritures, {
        centreIds: budget.axeIds ?? [params.centreDestinationId],
        periodeIds: budget.periodeId ? [budget.periodeId] : params.periodeIdsExercice,
        natureChargeId: limiteeAuCompte ? params.natureChargeId : undefined,
    });

    const consommeActuel = Math.max(enveloppe.montantConsomme, consommeEcritures);
    const seuil = budget.seuilAlerte ?? SEUIL_ALERTE_BUDGET_DEFAUT;
    const consommeApres = consommeActuel + params.montantAjoute;
    const tauxApres = (consommeApres / montantAlloue) * 100;
    const depassement = consommeApres > montantAlloue;
    const alerte = tauxApres >= seuil;

    const centreLabel = params.centreDestinationLibelle ?? 'Centre destination';
    const portee = [
        limiteeAuCompte ? params.natureChargeLibelle : 'toutes natures de charge',
        budget.periodeId ? params.periodeLibelle : "budget de l'exercice",
    ]
        .filter(Boolean)
        .join(', ');
    const detail = `${centreLabel} (${portee}) : ${tauxApres.toFixed(1)} % du budget après cette saisie (${consommeApres.toLocaleString('fr-FR')} / ${montantAlloue.toLocaleString('fr-FR')} XAF).`;

    return {
        alerte: alerte || depassement,
        depassement,
        tauxApres,
        budgetAlloue: montantAlloue,
        consommeActuel,
        consommeApres,
        seuil,
        message: depassement ? detail : `Seuil d'alerte de ${seuil} % atteint. ${detail}`,
    };
}

import type { PlanAnalytique } from "@/lib/analytique/types";
import type { ExerciceComptableDto } from "@/src/lib2/models/ExerciceComptableDto";

/**
 * Le plan analytique d'une organisation, c'est ses comptes de classe 9 pour un exercice : il y a donc
 * un plan par exercice comptable, actif tant que l'exercice n'est pas clôturé.
 */
export function plansFromExercices(exercices: ExerciceComptableDto[]): PlanAnalytique[] {
    return exercices
        .filter((e) => e.id)
        .map((e) => ({
            id: e.id!,
            code: e.code ?? "",
            libelle: e.libelle || e.code || "Exercice",
            exerciceId: e.id!,
            statut: e.cloture ? ("ARCHIVE" as const) : ("ACTIF" as const),
            dateCreation: e.date_debut ?? "",
            hasEcritures: false,
        }));
}

/** Plan de l'exercice actif, sinon du premier exercice encore ouvert. */
export function planCourant(exercices: ExerciceComptableDto[]): PlanAnalytique | undefined {
    const plans = plansFromExercices(exercices);
    const actif = exercices.find((e) => e.actif && !e.cloture);
    return plans.find((p) => p.id === actif?.id) ?? plans.find((p) => p.statut === "ACTIF");
}

export function libellePlan(plans: PlanAnalytique[], planId: string): string {
    return plans.find((p) => p.id === planId)?.libelle ?? "exercice non retrouvé";
}

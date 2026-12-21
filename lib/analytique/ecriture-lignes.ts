import type { EcritureAnalytique } from "@/lib/analytique/ecriture-analytique";

export interface LigneImputationAnalytique {
    centreId: string;
    natureChargeId: string;
    montant: number;
    libelle?: string;
    quantiteUO?: number;
}

/** Génère les lignes d'imputation (+ / −) selon la présence d'un centre source. */
export function buildLignesImputation(
    entry: Pick<
        EcritureAnalytique,
        "centreSourceId" | "centreDestinationId" | "natureChargeId" | "montant" | "quantiteUO" | "libelleOperation"
    >,
): LigneImputationAnalytique[] {
    if (entry.centreSourceId && entry.montant > 0) {
        return [
            {
                centreId: entry.centreSourceId,
                natureChargeId: entry.natureChargeId,
                montant: -entry.montant,
                libelle: `${entry.libelleOperation} (sortie)`,
            },
            {
                centreId: entry.centreDestinationId,
                natureChargeId: entry.natureChargeId,
                montant: entry.montant,
                libelle: `${entry.libelleOperation} (entrée)`,
                quantiteUO: entry.quantiteUO,
            },
        ];
    }

    return [
        {
            centreId: entry.centreDestinationId,
            natureChargeId: entry.natureChargeId,
            montant: entry.montant,
            libelle: entry.libelleOperation,
            quantiteUO: entry.quantiteUO,
        },
    ];
}

export function formatMontantSigne(montant: number, currency = "XAF"): string {
    const sign = montant >= 0 ? "+" : "−";
    return `${sign}${Math.abs(montant).toLocaleString("fr-FR")} ${currency}`;
}

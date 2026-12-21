export type TypeJournalAnalytique =
    | "OPERATIONS_DIRECTES"
    | "VIREMENTS_RECLASSEMENTS"
    | "CHARGES_SUPPLEMENTAIRES";

export type ExigenceCentreSource = "OPTIONNELLE" | "OBLIGATOIRE" | "DESACTIVEE";

export interface JournalAnalytiqueConfig {
    id: string;
    code: string;
    libelle: string;
    type: TypeJournalAnalytique;
    exigenceCentreSource: ExigenceCentreSource;
    /** Compte classe 90 — reflet / contrepartie par défaut */
    compteRefletDefaut?: string;
    actif: boolean;
}

export const TYPE_JOURNAL_LABELS: Record<TypeJournalAnalytique, string> = {
    OPERATIONS_DIRECTES: "Opérations Directes",
    VIREMENTS_RECLASSEMENTS: "Virements / Reclassements Inter-Centres",
    CHARGES_SUPPLEMENTAIRES: "Charges Supplétives",
};

export const COMPTES_REFLET_CLASSE_90 = [
    { code: "900000", libelle: "Contrepartie analytique" },
    { code: "906061", libelle: "Charges réfléchies - Électricité" },
    { code: "906411", libelle: "Charges réfléchies - Salaires" },
    { code: "906132", libelle: "Charges réfléchies - Loyers" },
];

export function journalAfficheCentreSource(journal: JournalAnalytiqueConfig): boolean {
    return journal.exigenceCentreSource !== "DESACTIVEE";
}

export function journalCentreSourceObligatoire(journal: JournalAnalytiqueConfig): boolean {
    return journal.exigenceCentreSource === "OBLIGATOIRE";
}

export function generateJournalCode(): string {
    return `JAL_${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

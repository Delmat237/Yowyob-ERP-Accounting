/** Origine de l'écriture analytique autonome. */
export type MethodeSaisieEcritures = "MANUELLE" | "IMPORT_CG";
export type OrigineEcritureAnalytique = MethodeSaisieEcritures;

export type StatutEcritureAnalytique = "BROUILLON" | "VALIDEE" | "REJETEE";

export interface LigneEcritureAnalytique {
    centreId: string;
    natureChargeId: string;
    montant: number;
    libelle?: string;
    quantiteUO?: number;
}

export interface EcritureAnalytique {
    id: string;
    statut: StatutEcritureAnalytique;
    origine: MethodeSaisieEcritures;
    createdAt: string;
    validatedAt?: string;
    rejectReason?: string;

    journalId: string;
    dateEffet: string;
    numeroPiece: string;
    libelleOperation: string;

    centreSourceId?: string;
    centreDestinationId: string;
    axeId: string;
    /** Identifiant de la période (mensuelle) de l'écriture, malgré son nom historique. */
    exerciceAnalytiqueId: string;

    natureChargeId: string;
    montant: number;
    quantiteUO?: number;

    /** Lignes d'imputation (+ / −) générées à l'enregistrement. */
    lignes: LigneEcritureAnalytique[];

    ligneCGRef?: string;
}

const NUMERO_PIECE = /^(?:CA|ECRIT-ANALYTIQUE)-(\d{4})-(\d+)/;

/** Numéro qui suit le plus grand déjà utilisé cette année-là. */
export function prochainNumeroPiece(numerosExistants: string[], year: number): string {
    const dernier = numerosExistants.reduce((max, numero) => {
        const match = NUMERO_PIECE.exec(numero);
        return match && Number(match[1]) === year ? Math.max(max, Number(match[2])) : max;
    }, 0);
    return `ECRIT-ANALYTIQUE-${year}-${String(dernier + 1).padStart(4, "0")}`;
}

// Réexport des types journaux
export type {
    JournalAnalytiqueConfig,
    TypeJournalAnalytique,
    ExigenceCentreSource,
} from "@/lib/analytique/journal-analytique";

export {
    TYPE_JOURNAL_LABELS,
    COMPTES_REFLET_CLASSE_90,
    journalAfficheCentreSource,
    journalCentreSourceObligatoire,
    generateJournalCode,
} from "@/lib/analytique/journal-analytique";

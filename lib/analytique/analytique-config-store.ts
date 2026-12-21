import type { GlobalConfigAnalytique } from "@/lib/analytique/types";

export type AnalytiqueConfig = GlobalConfigAnalytique & {
    /** Active l'import des flux de la comptabilité générale (saisie manuelle toujours disponible). */
    importComptabiliteGeneraleActive: boolean;
};

/** Réglages de départ, identiques à ceux que le serveur applique à une nouvelle organisation. */
export const DEFAULT_CONFIG: AnalytiqueConfig = {
    devise: "FCFA",
    precision: 0,
    separateurMilliers: " ",
    bloquerApresClotureCG: true,
    joursGraceCloture: 5,
    autoriserSaisieRetroactive: false,
    methodeValorisationStocks: "CUMP",
    importComptabiliteGeneraleActive: false,
};

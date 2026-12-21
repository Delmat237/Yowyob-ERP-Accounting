/**
 * Types du module analytique. Aucune donnée d'exemple ici : les écrans affichent ce que renvoie
 * le serveur, ou une liste vide.
 */

// ─── Types CA ─────────────────────────────────────────────────────────────────
export type TypeAxe = "PRINCIPAL" | "AUXILIAIRE";
export type TypeCentre =
    | "CENTRE_TRAVAIL"
    | "CENTRE_RESPONSABILITE"
    | "CENTRE_PROFITS"
    | "CENTRE_RENTABILITE"
    | "CENTRE_AUXILIAIRE"
    | "CENTRE_PRINCIPAL";
export type MethodeStock = "CUMP" | "FIFO" | "LIFO";
export type StatutPeriode = "OUVERT" | "EN_COURS" | "CLOTURE";

import type { ClasseAnalytique } from "@/lib/analytique/classes-analytiques";

export type { ClasseAnalytique };
export { CLASSES_ANALYTIQUES } from "@/lib/analytique/classes-analytiques";

// ─── Types miroir Comptabilité Générale (Yowyob-ERP-Accounting) ───────────────
// Ces types reproduisent ExerciceComptableDto, PeriodeComptableDto et
// PlanComptableDto de l'API CG.

export interface ExerciceCG {
    id: string;
    code: string;           // ex: "EX-2026"
    libelle: string;        // ex: "Exercice 2026"
    dateDebut: string;
    dateFin: string;
    cloture: boolean;
    statut: "OUVERT" | "CLOTURE";
}

/** Période de la CG — format code YYYY-MM, liée à un exercice CG */
export interface PeriodeCG {
    id: string;
    code: string;           // ex: "2026-03" (format YYYY-MM)
    libelle: string;        // ex: "Mars 2026"
    dateDebut: string;
    dateFin: string;
    cloturee: boolean;
    exerciceCGId: string;   // FK → ExerciceCG.id
    /** Résultat net CG calculé pour cette période (produits - charges) */
    resultatNet: number;
    /** Montant total des charges enregistrées en CG cette période */
    totalChargesCG: number;
    /** Montant total des produits enregistrés en CG cette période */
    totalProduitsCG: number;
}

/** Compte du plan comptable général OHADA */
export interface CompteCG {
    id: string;
    noCompte: string;       // ex: "601", "641", "661"
    libelle: string;
    classe: number;         // 1–9 OHADA (6 = charges, 7 = produits)
    /** true = peut transiter en CA ; false = reste uniquement en CG */
    incorporable: boolean;
    actif: boolean;
    /** Catégorie concordance : charges supplétives, non incorporables… */
    categorieConc?: "NON_INC_CHARGE" | "NON_INC_PRODUIT" | "SUPPLETIVE" | "NORMALE";
}

// ─── Types CA ─────────────────────────────────────────────────────────────────

/** Type de section (classe 92) — ordre de répartition, sections homogènes. */
export type TypeSectionHomogene =
    | "CENTRE_AUXILIAIRE"
    | "CENTRE_PRINCIPAL"
    | "CENTRE_STRUCTURE";

export const TYPE_SECTION_LABELS: Record<TypeSectionHomogene, string> = {
    CENTRE_AUXILIAIRE: "Centre auxiliaire",
    CENTRE_PRINCIPAL: "Centre principal",
    CENTRE_STRUCTURE: "Centre de structure",
};

export interface CompteAnalytique {
    id: string;
    numero: string;         // ex: "906061", "923100"
    libelle: string;        // ex: "Charges réfléchies - Électricité", "Atelier Production"
    classe: ClasseAnalytique;
    actif: boolean;
    description?: string;
    /** Classe 92 — type de section pour la méthode des sections homogènes */
    typeSection?: TypeSectionHomogene;
    /** Classe 90 — numéro du compte CG miroir (liaison structurée CG ↔ CA) */
    compteCGMiroir?: string;
    compteCGMiroirId?: string;
    /** Plan analytique — période de validité du compte dans la nomenclature */
    dateDebut?: string;
    dateFin?: string;
}

export interface AxeAnalytique {
    id: string;
    code: string;
    libelle: string;
    type: TypeAxe;
    parentId?: string;
    actif: boolean;
    compteAnalytique9x?: string;
    uniteOeuvreId?: string;
    dateDebut?: string;
    dateFin?: string;
    description?: string;
}

export interface CentreAnalyse {
    id: string;
    code: string;
    libelle: string;
    nature: TypeCentre;
    uniteOeuvre: string;
    assietteFrais?: string;
    axeId: string; // Gardé pour compatibilité, mais on privilégiera le compte 92
    compteAnalytiqueId?: string; // Lien direct vers un compte de Classe 92
    actif: boolean;
    responsable?: string;
    budgetAlloue?: number;
    typePrestation?: "INTERNE" | "EXTERNE";
    exerciceId?: string;
    periodeId?: string;
}

export interface GlobalConfigAnalytique {
    devise: string;
    precision: number;       // nb decimales
    separateurMilliers: string;
    bloquerApresClotureCG: boolean;
    joursGraceCloture: number; // jours pour clore CA apres CG
    autoriserSaisieRetroactive: boolean;
    methodeValorisationStocks: MethodeStock;
}

export interface ChargeAnalytique {
    id: string;
    nature: string;
    montant: number;
    type: "DIRECTE" | "INDIRECTE";
    incorporable: boolean;
    centreId: string;
    periodeId: string;
    description?: string;
}

export interface PeriodeAnalytique {
    id: string;
    libelle: string;
    dateDebut: string;
    dateFin: string;
    statut: StatutPeriode;
    /** Exercice comptable (même référence que la CG : exercice_id). */
    exerciceId: string;
    /**
     * Référence période CG — identique à `id` par défaut (alignement 1:1).
     * Conservé pour flexibilité future (exception métier).
     */
    periodeCGId: string;
}

export interface CoutProduit {
    id: string;
    produitCode: string;
    produitLibelle: string;
    coutAchat: number;
    coutProduction: number;
    coutRevient: number;
    methodeStock: MethodeStock;
    periodeId: string;
    /** Montants et quantités de la période. `undefined` = non renseigné, jamais estimé. */
    coutMainOeuvre?: number;
    chiffreAffaires?: number;
    chargesVariables?: number;
    chargesFixesSpecifiques?: number;
    quantitePrevue?: number;
    quantiteReelle?: number;
}

export interface EcartAnalyse {
    libelle: string;
    quantiteReelle: number;
    quantitePreetablie: number;
    prixReel: number;
    prixPreetabli: number;
    ecartGlobal: number;
    ecartQuantite: number;
    ecartPrix: number;
}

// ─── Budget ───────────────────────────────────────────────────────────────────
export type StatutBudget = "BROUILLON" | "VALIDE" | "REVISE";

export interface LigneBudget {
    id: string;
    centreId: string;
    axeId: string;
    nature: string;
    montantBudget: number;
    montantReel: number;
    periodeId: string;
}

export interface BudgetAnalytique {
    id: string;
    libelle: string;
    exercice: string;
    periodeId: string;
    statut: StatutBudget;
    lignes: LigneBudget[];
}

// ─── Ventilation multi-axes ───────────────────────────────────────────────────
export interface VentilationAxe {
    axeId: string;
    centreId: string;
    pourcentage: number; // 0-100, somme doit = 100
}

export interface ChargeVentilee {
    id: string;
    chargeSourceId: string; // réf. à une écriture de la CG
    compteCG: string;       // noCompte CG source (ex: "601", "641")
    libelle: string;
    montantTotal: number;
    incorporable: boolean;
    periodeId: string;      // période analytique
    periodeCGId: string;    // période CG source (traçabilité)
    ventilations: VentilationAxe[];
}

// ─── Concordance CG/CA ────────────────────────────────────────────────────────
export type TypeDifference =
    | "CHARGE_NON_INC"
    | "PRODUIT_NON_INC"
    | "CHARGE_SUPPLETIVE"
    | "PRODUIT_SUPPLETIF"
    | "DIFF_AMORT"
    | "DIFF_IMPUTATION"
    | "DIFF_INVENTAIRE";

export interface LigneConcordance {
    id: string;
    type: TypeDifference;
    label: string;
    description: string;
    /** "+" = s'ajoute au résultat CG pour obtenir le résultat CA */
    signe: "+" | "-";
    montant: number;
    /** Si lié à une charge ventilée, référence son id */
    chargeVentileeId?: string;
}

// ─── Plan Analytique ──────────────────────────────────────────────────────────
export type StatutPlan = "ACTIF" | "ARCHIVE";

export interface PlanAnalytique {
    id: string;
    code: string;
    libelle: string;
    exerciceId: string;   // lié à un exercice CG
    statut: StatutPlan;
    dateCreation: string;
    /** true si des écritures analytiques y sont rattachées (bloque la modification) */
    hasEcritures: boolean;
}

// ─── Unités d'Œuvre ───────────────────────────────────────────────────────────
export type NatureUO = "PHYSIQUE" | "MONETAIRE";

export interface UniteOeuvre {
    id: string;
    code: string;           // ex: "HM", "KM", "MOD"
    libelle: string;        // ex: "Heure Machine"
    nature: NatureUO;
    uniteMesure: string;    // ex: "h", "km", "FCFA"
    centresLies: string[];  // FKs → CentreAnalyse.id
    hasCalculs: boolean;    // true = impossible de changer libelle/nature
    description?: string;
    volumePrevuPeriode?: number;
}

// ─── Incorporations des Charges ───────────────────────────────────────────────
export type ModeIncorporation = "INCORPORABLE" | "NON_INCORPORABLE" | "SUBSTITUTION";

export interface RegleIncorporation {
    id: string;
    compteCGId: string;     // FK → CompteCG.id
    compteCGNo: string;     // noCompte pour affichage
    libelle: string;
    mode: ModeIncorporation;
    tauxSubstitution?: number;   // % si mode = SUBSTITUTION
    montantSubstitution?: number; // montant fixe si mode = SUBSTITUTION
    baseCalcul?: string;         // description base de calcul
    justification?: string;
    compteEcart97?: string;      // compte analytique 97xx pour l'écart
    periodeId?: string;          // null = toutes périodes
    dateDebut?: string;          // validité debut
    dateFin?: string;            // validité fin
    hasEcritures: boolean;       // bloque suppression
}

// ─── Méthode de Valorisation des Stocks ──────────────────────────────────────
export type MethodeValorisation = "CUMP_PERIODE" | "CUMP_ENTREE" | "FIFO" | "LIFO";

export interface RegleValorisationStock {
    id: string;
    familleId: string;      // famille ou article
    familleLibelle: string;
    methode: MethodeValorisation;
    dateApplication: string;
    actif: boolean;
    /** Historique des méthodes précédentes */
    historique: { methode: MethodeValorisation; du: string; au: string }[];
}

// ─── Méthode de Calcul des Coûts ─────────────────────────────────────────────
export type MethodeCalculCout =
    | "COUTS_COMPLETS"
    | "COUTS_VARIABLES"
    | "IMPUTATION_RATIONNELLE"
    | "COUTS_DIRECTS";

export type StatutMethode = "ACTIF" | "ARCHIVE";

export interface ActiviteNormale {
    centreId: string;
    centreLibelle: string;
    activiteNormale: number;  // ex: 1000 heures machine
    unite: string;
}

export interface MethodeCalculCoût {
    id: string;
    methode: MethodeCalculCout;
    planAnalytiqueId: string;
    dateApplication: string;
    statut: StatutMethode;
    /** Rempli uniquement si methode = IMPUTATION_RATIONNELLE */
    activitesNormales: ActiviteNormale[];
    description: string;
}

// ─── Prix de Cessions Internes ────────────────────────────────────────────────
export type MethodeCession = "COUT_COMPLET" | "PRIX_MARCHE" | "PRIX_CONVENTIONNEL";

export interface PrixCessionInterne {
    id: string;
    centreCedantId: string;
    centreCedantLibelle: string;
    centreBeneficiaireId: string;
    centreBeneficiaireLibelle: string;
    prestationLibelle: string;
    methode: MethodeCession;
    prixUnitaire: number;
    uniteId: string;
    uniteLibelle: string;
    dateDebut: string;
    dateFin?: string;
    hasImputations: boolean;
    /** Versions historiques */
    versions: { prixUnitaire: number; du: string; au: string; methode: MethodeCession }[];
}

// ─── Coûts Standards (Préétablis) ─────────────────────────────────────────────
export type ComposanteCout = "MATIERES" | "MOD" | "CHARGES_INDIRECTES";

export interface LigneCoutStandard {
    id: string;
    composante: ComposanteCout;
    centreId?: string;        // pour CHARGES_INDIRECTES
    centreLibelle?: string;
    libelle: string;
    quantiteStandard: number;
    coutUnitaireStandard: number;
    coutStandardTotal: number; // calculé auto : qté × coût unitaire
    activiteNormale?: number;  // pour imputation rationnelle
}

export interface FicheCoutStandard {
    id: string;
    produitCode: string;
    produitLibelle: string;
    periodeRefId: string;     // période sur laquelle le standard est valable
    planAnalytiqueId: string;
    lignes: LigneCoutStandard[];
    /** true si la période a démarré (bloque modification) */
    periodeCommencee: boolean;
}

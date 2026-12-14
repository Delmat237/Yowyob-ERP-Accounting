import type { AccountingRole } from '@/src/lib/auth/roles';

/**
 * Rôles « super-utilisateur » : propriétaire / administrateur d'organisation /
 * administrateur transverse. Alignés sur le backend (OWNER = ADMIN, cf.
 * {@code AccountingAuthorities}) : ils obtiennent l'accès comptable intégral
 * sans qu'on leur assigne un rôle comptable dédié.
 */
const SUPER_ROLES = ['ADMIN', 'OWNER', 'ORGANIZATION_ADMIN'];

/**
 * Codes de rôle du Kernel rattachés à chaque rôle comptable de KSM Accounting.
 * `ACCOUNTANT` est le code du modèle de rôle par défaut du Kernel (cf. son guide
 * d'intégration Accounting) : c'est un comptable.
 */
const RESPONSABLE_CODES = ['RESPONSABLE_COMPTABLE', 'ACCOUNTING_RESPONSABLE'];
const COMPTABLE_CODES = ['COMPTABLE', 'ACCOUNTANT', 'ACCOUNTING_COMPTABLE'];
const AIDE_CODES = ['AIDE_COMPTABLE', 'ACCOUNTING_AIDE_COMPTABLE'];

/** Normalise une autorité : retire le préfixe `ROLE_` et le suffixe de scope `#TENANT`/`#ORGANIZATION:...`. */
export function normalizeRole(role: string): string {
    return role.replace(/^ROLE_/, '').split('#')[0].trim().toUpperCase();
}

/**
 * Rôle comptable porté par une liste de rôles (codes de rôle du Kernel, autorités).
 * Priorité : super-utilisateur puis RESPONSABLE_COMPTABLE > COMPTABLE > AIDE_COMPTABLE.
 * Un OWNER/ADMIN est mappé sur RESPONSABLE_COMPTABLE (accès intégral).
 * Renvoie null si aucun rôle comptable n'est trouvé.
 */
export function extractAccountingRole(roles?: string[] | null): AccountingRole | null {
    if (!roles || roles.length === 0) return null;

    const normalized = roles.filter((r) => typeof r === 'string').map(normalizeRole);
    const has = (codes: string[]) => normalized.some((r) => codes.includes(r));

    if (has(SUPER_ROLES)) return 'RESPONSABLE_COMPTABLE';
    if (has(RESPONSABLE_CODES)) return 'RESPONSABLE_COMPTABLE';
    if (has(COMPTABLE_CODES)) return 'COMPTABLE';
    if (has(AIDE_CODES)) return 'AIDE_COMPTABLE';

    return null;
}

/** Page d'arrivée après la connexion, selon le rôle comptable. */
export const ROLE_HOME_PATHS: Record<AccountingRole, string> = {
    RESPONSABLE_COMPTABLE: '/accounting/dashboard',
    COMPTABLE: '/accounting/entries',
    // Les brouillards (saisie semi-automatique) sont le cœur du travail de l'aide-comptable.
    AIDE_COMPTABLE: '/accounting/semi-auto-entries',
};

export function homePathForRole(role: AccountingRole): string {
    return ROLE_HOME_PATHS[role] ?? '/accounting/dashboard';
}

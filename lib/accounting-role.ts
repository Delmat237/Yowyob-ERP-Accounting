import type { AccountingRole } from '@/src/lib/auth/roles';

/**
 * Les trois seuls codes de rôle du Kernel qui ouvrent KSM Accounting (créés par
 * l'équipe Kernel). Mêmes codes que le backend ({@code AccountingAuthorities}).
 *
 * Décision du 17/12/2026 : le propriétaire ou l'administrateur d'organisation
 * (OWNER, ORGANIZATION_ADMIN, ADMIN) n'a PAS d'accès automatique : il doit
 * recevoir l'un de ces rôles comptables comme tout le monde.
 */
const RESPONSABLE_CODES = ['RESPONSABLE_COMPTABLE'];
const COMPTABLE_CODES = ['COMPTABLE'];
const AIDE_CODES = ['AIDE_COMPTABLE'];

/** Normalise une autorité : retire le préfixe `ROLE_` et le suffixe de scope `#TENANT`/`#ORGANIZATION:...`. */
export function normalizeRole(role: string): string {
    return role.replace(/^ROLE_/, '').split('#')[0].trim().toUpperCase();
}

/**
 * Rôle comptable porté par une liste de rôles (codes de rôle du Kernel, autorités).
 * Priorité : RESPONSABLE_COMPTABLE > COMPTABLE > AIDE_COMPTABLE.
 * Renvoie null si aucun rôle comptable n'est trouvé (y compris pour un OWNER sans rôle comptable).
 */
export function extractAccountingRole(roles?: string[] | null): AccountingRole | null {
    if (!roles || roles.length === 0) return null;

    const normalized = roles.filter((r) => typeof r === 'string').map(normalizeRole);
    const has = (codes: string[]) => normalized.some((r) => codes.includes(r));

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

/**
 * Logique pure de la connexion par le portail YowAuth (sans DOM ni stockage),
 * pour être testée sous Node. Les effets (redirection, fetch, localStorage)
 * vivent dans `lib/sso.ts` et `lib/accounting-workspace.ts`.
 *
 * Protocole : OAuth 2 « code d'autorisation » avec PKCE S256 (RFC 6749 §4.1, RFC 7636),
 * tel que l'implémentent le portail (`auth.yowyob.com/authorize`) et le Kernel
 * (`POST /oauth2/token`, `grant_type=authorization_code`).
 */

/** Paramètres publics renvoyés par le backend (`GET /api/auth/sso/config`). */
export type SsoConfig = {
    authorizationEndpoint: string;
    clientId: string;
    serviceCode?: string;
};

/**
 * `login` : forcer l'écran de connexion du portail ; `create` : ouvrir l'inscription ;
 * `null` : réutiliser la session YowAuth déjà ouverte (vraie expérience SSO).
 */
export type SsoPrompt = 'login' | 'create' | null;

/** Demande en cours, gardée dans le navigateur entre l'aller et le retour. */
export type PendingSsoRequest = {
    state: string;
    codeVerifier: string;
    redirectUri: string;
    createdAt: number;
};

/** Le portail garde une demande 30 min ; au-delà, on la considère abandonnée. */
export const PENDING_SSO_TTL_MS = 30 * 60 * 1000;

/** Chemin de retour, enregistré tel quel côté Kernel pour chaque domaine. */
export const SSO_CALLBACK_PATH = '/auth/callback';

/** Choix de l'organisation et de l'agence, juste après la connexion. */
export const WORKSPACE_SELECTION_PATH = '/auth/espace';

/** RFC 7636 §4.1 : 43 à 128 caractères non réservés. */
const PKCE_VALUE = /^[A-Za-z0-9\-._~]{43,128}$/;

export function base64UrlEncode(bytes: Uint8Array): string {
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Valeur aléatoire URL-safe (32 octets → 43 caractères). */
export function randomUrlSafe(byteLength = 32): string {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return base64UrlEncode(bytes);
}

export function isValidPkceValue(value: string): boolean {
    return PKCE_VALUE.test(value);
}

/** Défi S256 : BASE64URL(SHA256(ASCII(verifier))), sans bourrage. */
export async function pkceChallenge(codeVerifier: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
    return base64UrlEncode(new Uint8Array(digest));
}

/** Adresse de retour pour l'origine courante (exactement celle enregistrée côté Kernel). */
export function callbackUrlFor(origin: string): string {
    return `${origin.replace(/\/+$/, '')}${SSO_CALLBACK_PATH}`;
}

/** URL de la page d'autorisation du portail. */
export function buildAuthorizeUrl(params: {
    config: SsoConfig;
    redirectUri: string;
    state: string;
    codeChallenge: string;
    prompt?: SsoPrompt;
}): string {
    const url = new URL(params.config.authorizationEndpoint);
    url.searchParams.set('client_id', params.config.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    if (params.prompt) url.searchParams.set('prompt', params.prompt);
    return url.toString();
}

export type CallbackParams = { code: string | null; state: string | null; error: string | null };

export type CallbackCheck =
    | { ok: true; code: string; pending: PendingSsoRequest }
    | { ok: false; message: string };

/**
 * Vérifie le retour du portail avant tout échange : présence du code, demande en
 * cours non expirée, et `state` identique (protection contre une connexion forcée).
 */
export function checkCallback(
    params: CallbackParams,
    pending: PendingSsoRequest | null,
    now: number,
): CallbackCheck {
    if (params.error) {
        return { ok: false, message: 'La connexion a été annulée ou refusée sur le portail Yowyob.' };
    }
    if (!params.code) {
        return { ok: false, message: 'Le portail Yowyob n\'a pas renvoyé de code de connexion.' };
    }
    if (!pending) {
        return { ok: false, message: 'Aucune connexion en cours dans ce navigateur. Recommencez la connexion.' };
    }
    if (now - pending.createdAt > PENDING_SSO_TTL_MS) {
        return { ok: false, message: 'La demande de connexion a expiré. Recommencez la connexion.' };
    }
    if (!params.state || params.state !== pending.state) {
        return { ok: false, message: 'La réponse du portail ne correspond pas à la demande de connexion. Recommencez la connexion.' };
    }
    return { ok: true, code: params.code, pending };
}

// ─── Organisations et agences (réponses du Kernel) ──────────────────────────

/**
 * Entrée de `GET /api/auth/me/workspaces?serviceCode=ACCOUNTING` : une par rôle attribué.
 * `scopeType` dit si le rôle porte sur toute l'organisation (`ORGANIZATION`) ou sur une
 * agence (`AGENCY`). Pour un rôle d'agence, le Kernel doit renvoyer l'organisation de
 * l'agence dans `organizationId` et l'agence dans `agencyId` / `agencyName`.
 */
export type KernelWorkspace = {
    tenantId?: string | null;
    organizationId?: string | null;
    organizationCode?: string | null;
    organizationName?: string | null;
    organizationLogoUri?: string | null;
    roleCode?: string | null;
    roleName?: string | null;
    scopeType?: string | null;
    agencyId?: string | null;
    agencyCode?: string | null;
    agencyName?: string | null;
    permissions?: string[] | null;
    serviceCode?: string | null;
    accessGranted?: boolean | null;
    accessDeniedReason?: string | null;
};

/** Rôles détenus à UN niveau : toute l'organisation, ou une agence. Jamais mélangés. */
export type RoleGrant = {
    roleCodes: string[];
    permissions: string[];
};

/** Rôle(s) d'une personne sur une agence précise. */
export type AgencyGrant = RoleGrant & {
    agencyId: string;
    agencyCode: string | null;
    agencyName: string | null;
};

/**
 * Organisation proposée à l'utilisateur. Deux niveaux de rôle, indépendants :
 * - `organizationGrant` : rôle comptable d'organisation, qui ouvre le récapitulatif
 *   de toutes les agences ;
 * - `agencyGrants` : rôles comptables d'agence, chacun n'ouvrant que son agence.
 * Un rôle d'organisation n'ouvre pas l'espace d'une agence : il faut un rôle sur l'agence.
 */
export type AccountingOrganization = {
    organizationId: string;
    tenantId: string;
    code: string | null;
    name: string;
    logoUri: string | null;
    organizationGrant: RoleGrant | null;
    agencyGrants: AgencyGrant[];
};

export type AccountingOrganizations = {
    /** Organisations où l'utilisateur a au moins un rôle comptable. */
    organizations: AccountingOrganization[];
    /** Organisations abonnées où il est membre, mais sans aucun rôle comptable. */
    withoutAccountingRole: string[];
    /** Organisations où le Kernel refuse l'accès à ACCOUNTING, avec la raison qu'il donne. */
    deniedOrganizations: DeniedOrganization[];
    /** Rôles portés au niveau du tenant (ou sans organisation) : ils n'ouvrent aucun espace. */
    tenantRoleCodes: string[];
};

export type DeniedOrganization = {
    name: string;
    reason: string | null;
};

function addRoles(grant: RoleGrant, ws: KernelWorkspace): void {
    if (ws.roleCode && !grant.roleCodes.includes(ws.roleCode)) grant.roleCodes.push(ws.roleCode);
    for (const p of ws.permissions ?? []) {
        if (p && !grant.permissions.includes(p)) grant.permissions.push(p);
    }
}

/** Toutes les autorités d'un niveau, pour en déduire le rôle comptable. */
export function grantAuthorities(grant: RoleGrant): string[] {
    return [...grant.roleCodes, ...grant.permissions];
}

/**
 * Regroupe les rôles par organisation, en séparant rôle d'organisation et rôles
 * d'agence. Ne garde que les organisations abonnées (accès accordé par le Kernel)
 * et, à chaque niveau, les rôles reconnus comme comptables par `isAccountingGrant`.
 * Un rôle d'agence sans identifiant d'agence est ignoré : on ne saurait pas quoi ouvrir.
 */
export function groupAccountingOrganizations(
    workspaces: KernelWorkspace[],
    isAccountingGrant: (grant: RoleGrant) => boolean,
): AccountingOrganizations {
    const byOrg = new Map<string, AccountingOrganization>();
    const denied = new Map<string, DeniedOrganization>();
    const tenantRoleCodes: string[] = [];
    for (const ws of workspaces ?? []) {
        if (!ws) continue;
        const scope = (ws.scopeType ?? 'ORGANIZATION').trim().toUpperCase();
        if ((scope !== 'ORGANIZATION' && scope !== 'AGENCY') || !ws.organizationId) {
            // Rôle de tenant (ou de plateforme) : il ne désigne ni organisation ni agence.
            const code = ws.roleCode?.trim();
            if (code && !tenantRoleCodes.includes(code)) tenantRoleCodes.push(code);
            continue;
        }
        if (ws.accessGranted !== true) {
            if (!denied.has(ws.organizationId)) {
                denied.set(ws.organizationId, {
                    name: (ws.organizationName || ws.organizationCode || 'Organisation').trim(),
                    reason: ws.accessDeniedReason?.trim() || null,
                });
            }
            continue;
        }
        if (!ws.tenantId) continue;
        if (scope === 'AGENCY' && !ws.agencyId) continue;

        let org = byOrg.get(ws.organizationId);
        if (!org) {
            org = {
                organizationId: ws.organizationId,
                tenantId: ws.tenantId,
                code: ws.organizationCode ?? null,
                name: (ws.organizationName || ws.organizationCode || 'Organisation').trim(),
                logoUri: ws.organizationLogoUri ?? null,
                organizationGrant: null,
                agencyGrants: [],
            };
            byOrg.set(ws.organizationId, org);
        }

        if (scope === 'ORGANIZATION') {
            org.organizationGrant ??= { roleCodes: [], permissions: [] };
            addRoles(org.organizationGrant, ws);
        } else {
            let grant = org.agencyGrants.find((g) => g.agencyId === ws.agencyId);
            if (!grant) {
                grant = {
                    agencyId: ws.agencyId as string,
                    agencyCode: ws.agencyCode ?? null,
                    agencyName: ws.agencyName?.trim() || null,
                    roleCodes: [],
                    permissions: [],
                };
                org.agencyGrants.push(grant);
            }
            addRoles(grant, ws);
        }
    }

    const organizations: AccountingOrganization[] = [];
    const withoutAccountingRole: string[] = [];
    for (const org of byOrg.values()) {
        if (org.organizationGrant && !isAccountingGrant(org.organizationGrant)) org.organizationGrant = null;
        org.agencyGrants = org.agencyGrants.filter(isAccountingGrant);
        if (org.organizationGrant || org.agencyGrants.length > 0) {
            organizations.push(org);
        } else {
            withoutAccountingRole.push(org.name);
        }
    }
    organizations.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    withoutAccountingRole.sort((a, b) => a.localeCompare(b, 'fr'));
    // Une organisation accessible par un autre rôle n'est pas « refusée ».
    for (const id of byOrg.keys()) denied.delete(id);
    const deniedOrganizations = [...denied.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return { organizations, withoutAccountingRole, deniedOrganizations, tenantRoleCodes };
}

/** Pourquoi aucun espace n'est proposé, du plus précis au plus général. */
export type NoAccessReason =
    | { kind: 'no-role'; organizationNames: string[] }
    | { kind: 'no-access'; organizations: DeniedOrganization[] }
    | { kind: 'tenant-only'; roleCodes: string[] }
    | { kind: 'no-organization' };

export function explainNoAccess(result: AccountingOrganizations): NoAccessReason {
    if (result.withoutAccountingRole.length > 0) {
        return { kind: 'no-role', organizationNames: result.withoutAccountingRole };
    }
    if (result.deniedOrganizations.length > 0) {
        return { kind: 'no-access', organizations: result.deniedOrganizations };
    }
    if (result.tenantRoleCodes.length > 0) {
        return { kind: 'tenant-only', roleCodes: result.tenantRoleCodes };
    }
    return { kind: 'no-organization' };
}

/** Entrée de `GET /api/organizations/{organizationId}/agencies` (champs utiles). */
export type KernelAgency = {
    id?: string | null;
    code?: string | null;
    name?: string | null;
    shortName?: string | null;
    longName?: string | null;
    city?: string | null;
    active?: boolean | null;
    isHeadquarter?: boolean | null;
    deletedAt?: string | null;
};

export type AccountingAgency = {
    agencyId: string;
    code: string | null;
    name: string;
    city: string | null;
    isHeadquarter: boolean;
};

/** Agences actives, le siège en premier puis par nom. */
export function toAccountingAgencies(agencies: KernelAgency[]): AccountingAgency[] {
    return (agencies ?? [])
        .filter((a) => a && a.id && a.active !== false && !a.deletedAt)
        .map((a) => ({
            agencyId: a.id as string,
            code: a.code ?? null,
            name: (a.shortName || a.name || a.longName || a.code || 'Agence').trim(),
            city: a.city ?? null,
            isHeadquarter: a.isHeadquarter === true,
        }))
        .sort((a, b) => Number(b.isHeadquarter) - Number(a.isHeadquarter) || a.name.localeCompare(b.name, 'fr'));
}

/**
 * Espace de travail où l'on entre : le récapitulatif de l'organisation, ou une agence.
 * Le rôle appliqué est celui de CE niveau, jamais celui de l'autre.
 */
export type AccountingSpace =
    | { level: 'ORGANIZATION'; grant: RoleGrant }
    | { level: 'AGENCY'; agency: AccountingAgency; grant: RoleGrant };

/**
 * Espaces ouverts à l'utilisateur dans une organisation : le récapitulatif s'il a un
 * rôle d'organisation, puis chaque agence où il a un rôle d'agence. `agencies` (liste
 * du Kernel, si lisible) complète noms et villes et écarte les agences fermées ; sans
 * elle, on garde ce que disent les rôles.
 */
export function buildAccountingSpaces(
    organization: AccountingOrganization,
    agencies: AccountingAgency[] | null,
): AccountingSpace[] {
    const spaces: AccountingSpace[] = [];
    if (organization.organizationGrant) {
        spaces.push({ level: 'ORGANIZATION', grant: organization.organizationGrant });
    }
    const agencySpaces: Extract<AccountingSpace, { level: 'AGENCY' }>[] = [];
    for (const grant of organization.agencyGrants) {
        const known = agencies?.find((a) => a.agencyId === grant.agencyId);
        if (agencies && !known) continue; // agence fermée ou supprimée
        const agency: AccountingAgency = known ?? {
            agencyId: grant.agencyId,
            code: grant.agencyCode,
            name: grant.agencyName || grant.agencyCode || 'Agence',
            city: null,
            isHeadquarter: false,
        };
        agencySpaces.push({ level: 'AGENCY', agency, grant });
    }
    agencySpaces.sort((a, b) =>
        Number(b.agency.isHeadquarter) - Number(a.agency.isHeadquarter)
        || a.agency.name.localeCompare(b.agency.name, 'fr'));
    return [...spaces, ...agencySpaces];
}

/** Les réponses du Kernel sont enveloppées dans `{ success, data, message }`. */
export function unwrapKernelData<T>(body: unknown): T | null {
    if (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)) {
        return (body as { data: T }).data ?? null;
    }
    return (body as T) ?? null;
}

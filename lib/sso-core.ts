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

/** Entrée de `GET /api/auth/me/workspaces?serviceCode=ACCOUNTING` (une par rôle et organisation). */
export type KernelWorkspace = {
    tenantId?: string | null;
    organizationId?: string | null;
    organizationCode?: string | null;
    organizationName?: string | null;
    organizationLogoUri?: string | null;
    roleCode?: string | null;
    roleName?: string | null;
    scopeType?: string | null;
    permissions?: string[] | null;
    serviceCode?: string | null;
    accessGranted?: boolean | null;
    accessDeniedReason?: string | null;
};

/** Organisation proposée à l'utilisateur, avec tous ses rôles dans cette organisation. */
export type AccountingOrganization = {
    organizationId: string;
    tenantId: string;
    code: string | null;
    name: string;
    logoUri: string | null;
    roleCodes: string[];
    permissions: string[];
};

/**
 * Regroupe les espaces par organisation et ne garde que ceux où l'accès à
 * ACCOUNTING est accordé (organisation abonnée et utilisateur habilité).
 */
export function groupAccountingOrganizations(workspaces: KernelWorkspace[]): AccountingOrganization[] {
    const byOrg = new Map<string, AccountingOrganization>();
    for (const ws of workspaces ?? []) {
        if (!ws || ws.accessGranted !== true || !ws.organizationId || !ws.tenantId) continue;
        let org = byOrg.get(ws.organizationId);
        if (!org) {
            org = {
                organizationId: ws.organizationId,
                tenantId: ws.tenantId,
                code: ws.organizationCode ?? null,
                name: (ws.organizationName || ws.organizationCode || 'Organisation').trim(),
                logoUri: ws.organizationLogoUri ?? null,
                roleCodes: [],
                permissions: [],
            };
            byOrg.set(ws.organizationId, org);
        }
        if (ws.roleCode && !org.roleCodes.includes(ws.roleCode)) org.roleCodes.push(ws.roleCode);
        for (const p of ws.permissions ?? []) {
            if (p && !org.permissions.includes(p)) org.permissions.push(p);
        }
    }
    return [...byOrg.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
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

/** Les réponses du Kernel sont enveloppées dans `{ success, data, message }`. */
export function unwrapKernelData<T>(body: unknown): T | null {
    if (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)) {
        return (body as { data: T }).data ?? null;
    }
    return (body as T) ?? null;
}

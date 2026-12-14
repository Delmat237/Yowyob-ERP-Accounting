"use client";

import { apiUrl } from '@/lib/api-base';
import { syncOpenApiTokenAfterLogin } from '@/lib/openapi-auth';
import {
    buildAuthorizeUrl,
    callbackUrlFor,
    pkceChallenge,
    randomUrlSafe,
    unwrapKernelData,
    type PendingSsoRequest,
    type SsoConfig,
    type SsoPrompt,
} from '@/lib/sso-core';

/**
 * Connexion et inscription par le portail YowAuth (effets navigateur).
 *
 * Aller : `startSso` envoie l'utilisateur sur le portail avec un défi PKCE.
 * Retour : la page `/auth/callback` vérifie la réponse puis appelle `exchangeSsoCode` ;
 * le backend échange le code avec le secret de l'application (jamais exposé ici).
 * Ensuite : `refreshSession` renouvelle le jeton d'accès (≈ 15 min) avec le jeton de
 * rafraîchissement, via le relais `/api/kernel/**`.
 */

const PENDING_KEY = 'ksm.sso.pending';
/** Posé à la déconnexion : la connexion suivante redemande les identifiants sur le portail. */
const FORCE_LOGIN_KEY = 'ksm.sso.force_login';
export const REFRESH_TOKEN_KEY = 'refresh_token';
/** Émis dans l'onglet courant quand les jetons changent (l'événement `storage` ne l'est que dans les autres). */
export const SESSION_TOKENS_EVENT = 'ksm:session-tokens';

export type SsoMode = 'login' | 'signup';

export type SsoTokens = {
    accessToken: string;
    refreshToken?: string | null;
    expiresIn?: number;
    refreshExpiresIn?: number | null;
    tenantId?: string | null;
    organizationId?: string | null;
    userId?: string | null;
};

async function readError(res: Response, fallback: string): Promise<string> {
    const body = await res.json().catch(() => null) as { message?: string } | null;
    return body?.message || fallback;
}

export async function fetchSsoConfig(): Promise<SsoConfig> {
    const res = await fetch(apiUrl('/api/auth/sso/config'), { cache: 'no-store' });
    if (!res.ok) {
        throw new Error(await readError(res, 'Le service de connexion est indisponible. Réessayez plus tard.'));
    }
    const config = await res.json() as SsoConfig;
    if (!config?.authorizationEndpoint || !config?.clientId) {
        throw new Error('La connexion Yowyob n\'est pas configurée sur ce serveur.');
    }
    return config;
}

/** Redirige vers le portail YowAuth (connexion ou création de compte). */
export async function startSso(mode: SsoMode): Promise<void> {
    const config = await fetchSsoConfig();
    const codeVerifier = randomUrlSafe(32);
    const pending: PendingSsoRequest = {
        state: randomUrlSafe(32),
        codeVerifier,
        redirectUri: callbackUrlFor(window.location.origin),
        createdAt: Date.now(),
    };

    let prompt: SsoPrompt = null;
    if (mode === 'signup') {
        prompt = 'create';
    } else if (localStorage.getItem(FORCE_LOGIN_KEY)) {
        prompt = 'login';
    }

    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    const url = buildAuthorizeUrl({
        config,
        redirectUri: pending.redirectUri,
        state: pending.state,
        codeChallenge: await pkceChallenge(codeVerifier),
        prompt,
    });
    window.location.assign(url);
}

/** Lit ET retire la demande en cours : un code ne s'échange qu'une fois. */
export function takePendingSso(): PendingSsoRequest | null {
    try {
        const raw = sessionStorage.getItem(PENDING_KEY);
        sessionStorage.removeItem(PENDING_KEY);
        return raw ? JSON.parse(raw) as PendingSsoRequest : null;
    } catch {
        return null;
    }
}

/** Échange le code (via le backend) puis enregistre la session. */
export async function exchangeSsoCode(code: string, pending: PendingSsoRequest): Promise<SsoTokens> {
    const res = await fetch(apiUrl('/api/auth/sso/token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
            code,
            redirectUri: pending.redirectUri,
            codeVerifier: pending.codeVerifier,
        }),
    });
    if (!res.ok) {
        throw new Error(await readError(res, 'Connexion impossible. Recommencez la connexion.'));
    }
    const tokens = await res.json() as SsoTokens;
    if (!tokens?.accessToken) {
        throw new Error('Le service de connexion n\'a pas renvoyé de session.');
    }
    storeSsoTokens(tokens);
    localStorage.removeItem(FORCE_LOGIN_KEY);
    return tokens;
}

export function storeSsoTokens(tokens: SsoTokens): void {
    syncOpenApiTokenAfterLogin(tokens.accessToken);
    if (tokens.refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
    }
    if (tokens.tenantId) {
        localStorage.setItem('tenant_id', tokens.tenantId);
    }
    window.dispatchEvent(new Event(SESSION_TOKENS_EVENT));
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Renouvelle le jeton d'accès avec le jeton de rafraîchissement.
 * Renvoie false si la session ne peut pas être prolongée (il faut se reconnecter).
 * Les appels simultanés partagent la même requête.
 */
export function refreshSession(): Promise<boolean> {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
        const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
        if (!refreshToken) return false;
        try {
            const tenantId = localStorage.getItem('tenant_id');
            const res = await fetch(apiUrl('/api/kernel/auth/refresh'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}),
                },
                cache: 'no-store',
                body: JSON.stringify({ refreshToken }),
            });
            if (!res.ok) return false;
            const data = unwrapKernelData<{ accessToken?: string; refreshToken?: string }>(await res.json());
            if (!data?.accessToken) return false;
            storeSsoTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken ?? refreshToken });
            return true;
        } catch {
            return false;
        }
    })().finally(() => {
        refreshInFlight = null;
    });
    return refreshInFlight;
}

/**
 * Ferme la session côté Kernel (au mieux : une erreur réseau n'empêche pas la
 * déconnexion locale) et demande les identifiants à la prochaine connexion.
 */
export async function logoutFromKernel(): Promise<void> {
    localStorage.setItem(FORCE_LOGIN_KEY, '1');
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    try {
        await fetch(apiUrl('/api/kernel/auth/logout'), {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
            keepalive: true,
        });
    } catch {
        // Déconnexion locale quand même.
    }
}

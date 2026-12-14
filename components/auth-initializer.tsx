"use client";

import { useEffect } from "react";
import { clearSession, getJwtExp, getStoredToken, isTokenValid } from "@/lib/auth-session";
import { bindOpenApiClientsFromStorage } from "@/lib/openapi-auth";
import { REFRESH_TOKEN_KEY, SESSION_TOKENS_EVENT, refreshSession } from "@/lib/sso";
import { useAuth } from "@/hooks/use-auth";

/** On renouvelle le jeton d'accès une minute avant son expiration. */
const REFRESH_MARGIN_MS = 60_000;

export function AuthInitializer() {
    const { initFromStorage, clear } = useAuth();

    useEffect(() => {
        bindOpenApiClientsFromStorage();
        let timer: number | undefined;
        let cancelled = false;

        const endSession = () => {
            clearSession();
            clear();
        };

        // Planifie le prochain renouvellement d'après l'expiration du jeton courant.
        const schedule = () => {
            window.clearTimeout(timer);
            const token = getStoredToken();
            if (!token || !localStorage.getItem(REFRESH_TOKEN_KEY)) return;
            const exp = getJwtExp(token);
            if (exp === null) return;
            const delay = Math.max(0, exp * 1000 - Date.now() - REFRESH_MARGIN_MS);
            timer = window.setTimeout(async () => {
                const ok = await refreshSession();
                if (cancelled) return;
                if (ok) {
                    schedule();
                } else if (!isTokenValid(getStoredToken()) && navigator.onLine) {
                    // Session impossible à prolonger et jeton expiré : il faut se reconnecter.
                    endSession();
                }
            }, delay);
        };

        const start = async () => {
            const token = getStoredToken();
            if (token && !isTokenValid(token)) {
                // Jeton expiré : on tente de prolonger la session avant de la fermer.
                const ok = localStorage.getItem(REFRESH_TOKEN_KEY) ? await refreshSession() : false;
                if (cancelled) return;
                if (!ok) {
                    endSession();
                    return;
                }
            }
            initFromStorage();
            schedule();
        };

        // Un autre onglet a renouvelé ou fermé la session : on se recale.
        const onStorage = (event: StorageEvent) => {
            if (event.key === "auth_token" || event.key === REFRESH_TOKEN_KEY) schedule();
        };
        window.addEventListener("storage", onStorage);
        // Connexion ou renouvellement dans cet onglet (retour du portail, refresh).
        window.addEventListener(SESSION_TOKENS_EVENT, schedule);
        void start();

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            window.removeEventListener("storage", onStorage);
            window.removeEventListener(SESSION_TOKENS_EVENT, schedule);
        };
    }, [initFromStorage, clear]);

    return null;
}

import { apiErrorMessage } from "@/lib/analytique/api-error";
import { fetchWithOfflineCache } from "@/lib/offline/fetch-with-cache";

export type ServerListResult<T> = {
    data: T;
    fromCache: boolean;
    cachedAt?: string;
    /** Raison pour laquelle les données ne viennent pas du serveur, `null` si tout va bien. */
    notice: string | null;
};

/**
 * Charge une donnée du serveur. En cas d'échec, rend la dernière version réelle connue sur cet
 * appareil, ou la valeur vide — jamais un exemple — et dit pourquoi.
 */
export async function loadServerList<T>({
    cacheKey,
    fetcher,
    emptyValue,
    failureMessage,
}: {
    cacheKey: string;
    /** Réponse brute de l'API ou liste déjà extraite : l'enveloppe est retirée en aval. */
    fetcher: () => Promise<unknown>;
    emptyValue: T;
    failureMessage: string;
}): Promise<ServerListResult<T>> {
    let answered = false;
    let failure: unknown;
    const result = await fetchWithOfflineCache<T>({
        cacheKey,
        emptyValue,
        fetcher: async () => {
            try {
                const data = await fetcher();
                answered = true;
                return data;
            } catch (error) {
                failure = error;
                throw error;
            }
        },
    });

    if (answered && !result.fromCache) return { ...result, notice: null };

    const reason = failure ? apiErrorMessage(failure, failureMessage) : "Serveur injoignable.";
    return {
        ...result,
        notice: result.cachedAt ? `${reason} Dernières données connues affichées.` : reason,
    };
}

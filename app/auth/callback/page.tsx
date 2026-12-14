"use client";

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthShell } from '@/components/auth/auth-shell';
import { checkCallback, WORKSPACE_SELECTION_PATH } from '@/lib/sso-core';
import { exchangeSsoCode, startSso, takePendingSso } from '@/lib/sso';

/**
 * Retour du portail YowAuth : `?code=…&state=…` (ou `?error=…`).
 * Vérifie la réponse, fait échanger le code par le backend, puis passe au choix
 * de l'organisation et de l'agence.
 */
export default function SsoCallbackPage() {
    const router = useRouter();
    const handled = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [restarting, setRestarting] = useState(false);

    useEffect(() => {
        // Le code ne sert qu'une fois : ne jamais traiter deux fois le même retour.
        if (handled.current) return;
        handled.current = true;

        const params = new URLSearchParams(window.location.search);
        // On retire le code de la barre d'adresse et de l'historique.
        window.history.replaceState(null, '', window.location.pathname);

        const check = checkCallback(
            { code: params.get('code'), state: params.get('state'), error: params.get('error') },
            takePendingSso(),
            Date.now(),
        );
        if (!check.ok) {
            setError(check.message);
            return;
        }

        exchangeSsoCode(check.code, check.pending)
            .then(() => router.replace(WORKSPACE_SELECTION_PATH))
            .catch((e: unknown) => {
                setError(e instanceof Error && e.message !== 'Failed to fetch'
                    ? e.message
                    : 'Vérifiez votre connexion, puis recommencez la connexion.');
            });
    }, [router]);

    const restart = async () => {
        setRestarting(true);
        try {
            await startSso('login');
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Connexion impossible.');
            setRestarting(false);
        }
    };

    if (!error) {
        return (
            <AuthShell title="Connexion en cours" description="Ouverture de votre session Yowyob…">
                <div className="flex justify-center py-4">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
            </AuthShell>
        );
    }

    return (
        <AuthShell title="Connexion interrompue">
            <div className="flex items-start gap-3 p-3 rounded-lg text-sm border bg-red-50 border-red-200 text-red-800">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
                <Button className="flex-1" onClick={restart} disabled={restarting}>
                    {restarting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Recommencer la connexion
                </Button>
                <Button className="flex-1" variant="outline" onClick={() => router.replace('/')}>
                    Retour à l&apos;accueil
                </Button>
            </div>
        </AuthShell>
    );
}

"use client";

import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { YowyobLogo } from '@/components/brand/yowyob-logo';
import { startSso, type SsoMode } from '@/lib/sso';

interface LoginModalProps {
    isOpen: boolean;
    onClose: () => void;
}

/**
 * Connexion et inscription : elles se font sur le portail Yowyob (YowAuth), un seul
 * compte pour tout l'écosystème. Ce dialogue ne collecte aucun identifiant : il
 * redirige vers le portail, qui renvoie ensuite sur /auth/callback.
 */
export function LoginModal({ isOpen, onClose }: LoginModalProps) {
    const [pending, setPending] = useState<SsoMode | null>(null);

    const go = async (mode: SsoMode) => {
        setPending(mode);
        try {
            await startSso(mode);
            // La page est quittée : on laisse l'indicateur affiché.
        } catch (error: unknown) {
            const message = error instanceof Error && error.message !== 'Failed to fetch'
                ? error.message
                : 'Vérifiez votre connexion, puis réessayez.';
            toast.error(message);
            setPending(null);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
            <DialogContent className="sm:max-w-md w-full mx-4 bg-white rounded-xl shadow-xl border border-gray-200">
                <DialogHeader className="space-y-3 pb-2 border-b border-gray-100">
                    <div className="flex items-center justify-center">
                        <YowyobLogo size="lg" />
                    </div>
                    <DialogTitle className="text-center text-lg">Accéder à KSM Accounting</DialogTitle>
                    <DialogDescription className="text-sm text-gray-500 text-center">
                        La connexion se fait avec votre compte Yowyob, le même pour toutes les applications de l&apos;écosystème.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-3 pt-2">
                    <Button
                        type="button"
                        className="w-full h-11"
                        disabled={pending !== null}
                        onClick={() => go('login')}
                    >
                        {pending === 'login'
                            ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            : <LogIn className="mr-2 h-4 w-4" />}
                        Se connecter avec Yowyob
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        className="w-full h-11"
                        disabled={pending !== null}
                        onClick={() => go('signup')}
                    >
                        {pending === 'signup'
                            ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            : <UserPlus className="mr-2 h-4 w-4" />}
                        Créer un compte Yowyob
                    </Button>
                </div>

                <p className="flex items-start gap-2 text-xs text-gray-500 pt-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    Vous serez redirigé vers le portail sécurisé Yowyob, puis ramené ici pour choisir votre organisation et votre espace de travail.
                </p>
            </DialogContent>
        </Dialog>
    );
}

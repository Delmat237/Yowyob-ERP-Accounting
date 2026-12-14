import type { ReactNode } from 'react';
import { YowyobLogo } from '@/components/brand/yowyob-logo';

/** Cadre commun des pages de connexion (retour du portail, choix de l'espace). */
export function AuthShell({ title, description, children }: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    return (
        <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-10">
            <div className="w-full max-w-lg bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8 space-y-6">
                <div className="flex flex-col items-center gap-3 text-center">
                    <YowyobLogo size="lg" />
                    <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
                    {description && <p className="text-sm text-gray-500">{description}</p>}
                </div>
                {children}
            </div>
        </main>
    );
}

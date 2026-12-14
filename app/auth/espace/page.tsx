"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, ChevronLeft, Loader2, MapPin, Star, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthShell } from '@/components/auth/auth-shell';
import { useAuth } from '@/hooks/use-auth';
import { clearSession } from '@/lib/auth-session';
import { extractAccountingRole, homePathForRole } from '@/lib/accounting-role';
import {
    applyWorkspaceSelection,
    fetchAccountingOrganizations,
    fetchCurrentUserProfile,
    fetchOrganizationAgencies,
} from '@/lib/accounting-workspace';
import { logoutFromKernel, startSso } from '@/lib/sso';
import type { AccountingAgency, AccountingOrganization } from '@/lib/sso-core';

type Profile = Awaited<ReturnType<typeof fetchCurrentUserProfile>>;

type Step =
    | { kind: 'loading'; message: string }
    | { kind: 'organizations'; organizations: AccountingOrganization[] }
    | { kind: 'agencies'; organization: AccountingOrganization; agencies: AccountingAgency[] }
    | { kind: 'error'; message: string; retry?: () => void }
    | { kind: 'no-organization' };

/**
 * Choix de l'espace de travail après la connexion (et pour en changer plus tard) :
 * 1. l'organisation, parmi celles de l'utilisateur abonnées à ACCOUNTING ;
 * 2. l'agence de cette organisation ;
 * puis redirection vers la page de son rôle comptable.
 * Un choix unique est fait automatiquement.
 */
export default function WorkspaceSelectionPage() {
    const router = useRouter();
    const setUser = useAuth((s) => s.setUser);
    const [step, setStep] = useState<Step>({ kind: 'loading', message: 'Chargement de vos organisations…' });
    const [organizations, setOrganizations] = useState<AccountingOrganization[]>([]);
    const profileRef = useRef<Profile>(null);
    const started = useRef(false);

    const finish = useCallback((organization: AccountingOrganization, agency: AccountingAgency | null) => {
        const role = extractAccountingRole([...organization.roleCodes, ...organization.permissions]);
        if (!role) {
            setStep({
                kind: 'error',
                message: `Vous n'avez pas de rôle comptable dans « ${organization.name} ». Demandez à l'administrateur de votre organisation de vous en attribuer un.`,
            });
            return;
        }
        const user = applyWorkspaceSelection({ organization, agency, profile: profileRef.current });
        setUser(user);
        const firstName = user.firstName?.trim();
        toast.success(firstName ? `Bienvenue, ${firstName} !` : 'Connexion réussie', {
            description: agency ? `${organization.name} · ${agency.name}` : organization.name,
        });
        router.replace(homePathForRole(role));
    }, [router, setUser]);

    const chooseOrganization = useCallback(async (organization: AccountingOrganization) => {
        if (!extractAccountingRole([...organization.roleCodes, ...organization.permissions])) {
            finish(organization, null); // affiche le refus, sans charger les agences
            return;
        }
        setStep({ kind: 'loading', message: `Chargement des agences de « ${organization.name} »…` });
        try {
            const agencies = await fetchOrganizationAgencies(organization);
            if (agencies.length <= 1) {
                finish(organization, agencies[0] ?? null);
            } else {
                setStep({ kind: 'agencies', organization, agencies });
            }
        } catch (e: unknown) {
            setStep({
                kind: 'error',
                message: e instanceof Error ? e.message : 'Impossible de charger les agences.',
                retry: () => void chooseOrganization(organization),
            });
        }
    }, [finish]);

    const load = useCallback(async () => {
        setStep({ kind: 'loading', message: 'Chargement de vos organisations…' });
        try {
            const [orgs, profile] = await Promise.all([fetchAccountingOrganizations(), fetchCurrentUserProfile()]);
            profileRef.current = profile;
            setOrganizations(orgs);
            if (orgs.length === 0) {
                setStep({ kind: 'no-organization' });
            } else if (orgs.length === 1) {
                await chooseOrganization(orgs[0]);
            } else {
                setStep({ kind: 'organizations', organizations: orgs });
            }
        } catch (e: unknown) {
            setStep({
                kind: 'error',
                message: e instanceof Error ? e.message : 'Impossible de charger vos organisations.',
                retry: () => void load(),
            });
        }
    }, [chooseOrganization]);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        if (!localStorage.getItem('auth_token')) {
            router.replace('/');
            return;
        }
        void load();
    }, [load, router]);

    const switchAccount = async () => {
        await logoutFromKernel();
        clearSession();
        useAuth.getState().clear();
        await startSso('login').catch(() => router.replace('/'));
    };

    if (step.kind === 'loading') {
        return (
            <AuthShell title="Votre espace de travail" description={step.message}>
                <div className="flex justify-center py-4">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
            </AuthShell>
        );
    }

    if (step.kind === 'no-organization') {
        return (
            <AuthShell title="Aucune organisation disponible">
                <p className="text-sm text-gray-600">
                    Aucune de vos organisations n&apos;est abonnée à KSM Accounting, ou vous n&apos;y avez pas encore accès.
                    Demandez à l&apos;administrateur de votre organisation de souscrire au service Comptabilité
                    et de vous attribuer un rôle comptable.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                    <Button className="flex-1" variant="outline" onClick={switchAccount}>
                        Utiliser un autre compte
                    </Button>
                    <Button className="flex-1" variant="ghost" onClick={() => router.replace('/')}>
                        Retour à l&apos;accueil
                    </Button>
                </div>
            </AuthShell>
        );
    }

    if (step.kind === 'error') {
        return (
            <AuthShell title="Votre espace de travail">
                <div className="flex items-start gap-3 p-3 rounded-lg text-sm border bg-red-50 border-red-200 text-red-800">
                    <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{step.message}</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                    {step.retry && (
                        <Button className="flex-1" onClick={step.retry}>Réessayer</Button>
                    )}
                    {organizations.length > 1 && (
                        <Button
                            className="flex-1"
                            variant="outline"
                            onClick={() => setStep({ kind: 'organizations', organizations })}
                        >
                            Choisir une autre organisation
                        </Button>
                    )}
                    <Button className="flex-1" variant="ghost" onClick={switchAccount}>
                        Utiliser un autre compte
                    </Button>
                </div>
            </AuthShell>
        );
    }

    if (step.kind === 'organizations') {
        return (
            <AuthShell
                title="Choisissez votre organisation"
                description="Organisations abonnées à KSM Accounting auxquelles vous appartenez."
            >
                <div className="space-y-2">
                    {step.organizations.map((org) => (
                        <button
                            key={org.organizationId}
                            type="button"
                            onClick={() => void chooseOrganization(org)}
                            className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 text-left hover:border-blue-400 hover:bg-blue-50 transition"
                        >
                            <Building2 className="h-5 w-5 text-blue-600 shrink-0" />
                            <span className="min-w-0">
                                <span className="block text-sm font-medium text-gray-900 truncate">{org.name}</span>
                                {org.code && <span className="block text-xs text-gray-500">{org.code}</span>}
                            </span>
                        </button>
                    ))}
                </div>
            </AuthShell>
        );
    }

    return (
        <AuthShell
            title="Choisissez votre agence"
            description={`Agences de « ${step.organization.name} ».`}
        >
            <div className="space-y-2">
                {step.agencies.map((agency) => (
                    <button
                        key={agency.agencyId}
                        type="button"
                        onClick={() => finish(step.organization, agency)}
                        className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 text-left hover:border-blue-400 hover:bg-blue-50 transition"
                    >
                        <MapPin className="h-5 w-5 text-blue-600 shrink-0" />
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-gray-900 truncate">{agency.name}</span>
                            {(agency.city || agency.code) && (
                                <span className="block text-xs text-gray-500">
                                    {[agency.code, agency.city].filter(Boolean).join(' · ')}
                                </span>
                            )}
                        </span>
                        {agency.isHeadquarter && (
                            <span className="flex items-center gap-1 text-xs text-amber-700">
                                <Star className="h-3.5 w-3.5" /> Siège
                            </span>
                        )}
                    </button>
                ))}
            </div>
            {organizations.length > 1 && (
                <Button
                    type="button"
                    variant="link"
                    className="text-sm p-0 h-auto text-gray-500"
                    onClick={() => setStep({ kind: 'organizations', organizations })}
                >
                    <ChevronLeft className="mr-1 h-4 w-4" /> Changer d&apos;organisation
                </Button>
            )}
        </AuthShell>
    );
}

"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, ChevronLeft, Layers, Loader2, MapPin, Star, XCircle } from 'lucide-react';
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
import {
    buildAccountingSpaces,
    explainNoAccess,
    grantAuthorities,
    type AccountingOrganization,
    type AccountingSpace,
    type DeniedOrganization,
} from '@/lib/sso-core';
import { getRoleLabel } from '@/src/lib/auth/roles';

type Profile = Awaited<ReturnType<typeof fetchCurrentUserProfile>>;

type Step =
    | { kind: 'loading'; message: string }
    | { kind: 'organizations'; organizations: AccountingOrganization[] }
    | { kind: 'spaces'; organization: AccountingOrganization; spaces: AccountingSpace[] }
    | { kind: 'error'; message: string; retry?: () => void }
    | { kind: 'no-organization' }
    | { kind: 'no-role'; organizationNames: string[] }
    | { kind: 'no-access'; organizations: DeniedOrganization[] }
    | { kind: 'tenant-only'; roleCodes: string[] };

function spaceRole(space: AccountingSpace) {
    return extractAccountingRole(grantAuthorities(space.grant));
}

function spaceKey(space: AccountingSpace): string {
    return space.level === 'AGENCY' ? space.agency.agencyId : 'organization';
}

/**
 * Choix de l'espace de travail après la connexion (et pour en changer plus tard) :
 * 1. l'organisation, parmi celles abonnées à ACCOUNTING où la personne a un rôle comptable ;
 * 2. l'espace : le récapitulatif de l'organisation (rôle d'organisation) ou une agence
 *    où elle a un rôle d'agence. Sans rôle d'organisation, le choix d'une agence est
 *    obligatoire ; un rôle d'organisation n'ouvre pas, à lui seul, l'espace d'une agence ;
 * 3. redirection vers la page du rôle de l'espace choisi.
 * Un choix unique est fait automatiquement.
 */
export default function WorkspaceSelectionPage() {
    const router = useRouter();
    const setUser = useAuth((s) => s.setUser);
    const [step, setStep] = useState<Step>({ kind: 'loading', message: 'Chargement de vos organisations…' });
    const [organizations, setOrganizations] = useState<AccountingOrganization[]>([]);
    const profileRef = useRef<Profile>(null);
    const started = useRef(false);

    const finish = useCallback((organization: AccountingOrganization, space: AccountingSpace) => {
        const role = spaceRole(space);
        if (!role) {
            // Ne devrait pas arriver : seuls les rôles comptables ouvrent un espace.
            setStep({
                kind: 'error',
                message: `Vous n'avez pas de rôle comptable pour cet espace de « ${organization.name} ».`,
            });
            return;
        }
        const user = applyWorkspaceSelection({ organization, space, profile: profileRef.current });
        setUser(user);
        const firstName = user.firstName?.trim();
        toast.success(firstName ? `Bienvenue, ${firstName} !` : 'Connexion réussie', {
            description: space.level === 'AGENCY'
                ? `${organization.name} · ${space.agency.name}`
                : `${organization.name} · récapitulatif`,
        });
        router.replace(homePathForRole(role));
    }, [router, setUser]);

    const chooseOrganization = useCallback(async (organization: AccountingOrganization) => {
        let agencies = null;
        if (organization.agencyGrants.length > 0) {
            setStep({ kind: 'loading', message: `Chargement de vos agences dans « ${organization.name} »…` });
            agencies = await fetchOrganizationAgencies(organization);
        }
        const spaces = buildAccountingSpaces(organization, agencies);
        if (spaces.length === 0) {
            setStep({
                kind: 'error',
                message: `Les agences où vous avez un rôle dans « ${organization.name} » sont fermées. Contactez l'administrateur de votre organisation.`,
            });
        } else if (spaces.length === 1) {
            finish(organization, spaces[0]);
        } else {
            setStep({ kind: 'spaces', organization, spaces });
        }
    }, [finish]);

    const load = useCallback(async () => {
        setStep({ kind: 'loading', message: 'Chargement de vos organisations…' });
        try {
            const [result, profile] = await Promise.all([fetchAccountingOrganizations(), fetchCurrentUserProfile()]);
            profileRef.current = profile;
            const orgs = result.organizations;
            setOrganizations(orgs);
            if (orgs.length === 0) {
                setStep(explainNoAccess(result));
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

    const leaveButtons = (
        <div className="flex flex-col sm:flex-row gap-3">
            <Button className="flex-1" variant="outline" onClick={switchAccount}>
                Utiliser un autre compte
            </Button>
            <Button className="flex-1" variant="ghost" onClick={() => router.replace('/')}>
                Retour à l&apos;accueil
            </Button>
        </div>
    );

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
                    Votre compte Yowyob n&apos;est rattaché à aucune organisation. Demandez à l&apos;administrateur
                    de votre organisation de vous y ajouter, puis de vous attribuer un rôle comptable.
                </p>
                {leaveButtons}
            </AuthShell>
        );
    }

    if (step.kind === 'tenant-only') {
        return (
            <AuthShell title="Pas de rôle comptable">
                <p className="text-sm text-gray-600">
                    Vous n&apos;avez qu&apos;un rôle au niveau du tenant ({step.roleCodes.join(', ')}). Ce rôle ne donne pas accès à
                    la comptabilité : il faut un rôle comptable (Responsable comptable, Comptable ou Aide-comptable)
                    sur une organisation ou sur une agence. Demandez à l&apos;administrateur de votre organisation de vous
                    en attribuer un.
                </p>
                {leaveButtons}
            </AuthShell>
        );
    }

    if (step.kind === 'no-access') {
        return (
            <AuthShell title="Accès à la comptabilité refusé">
                <p className="text-sm text-gray-600">
                    Le service Yowyob indique que ces organisations n&apos;ont pas accès à KSM Accounting :
                </p>
                <ul className="mt-2 space-y-1 text-sm text-gray-700">
                    {step.organizations.map((o) => (
                        <li key={o.name}>
                            <span className="font-medium">« {o.name} »</span>
                            {o.reason ? <span className="text-gray-500"> : {o.reason}</span> : null}
                        </li>
                    ))}
                </ul>
                <p className="mt-2 text-sm text-gray-600">
                    Vérifiez que l&apos;organisation est bien abonnée au service Comptabilité, puis reconnectez-vous.
                </p>
                {leaveButtons}
            </AuthShell>
        );
    }

    if (step.kind === 'no-role') {
        return (
            <AuthShell title="Pas de rôle comptable">
                <p className="text-sm text-gray-600">
                    Vous êtes membre de {step.organizationNames.map((n) => `« ${n} »`).join(', ')}, mais vous n&apos;y avez
                    aucun rôle comptable, ni sur l&apos;organisation ni sur une agence. Demandez à l&apos;administrateur
                    de votre organisation de vous en attribuer un.
                </p>
                {leaveButtons}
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
                description="Organisations abonnées à KSM Accounting où vous avez un rôle comptable."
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

    const { organization, spaces } = step;
    const hasOrganizationSpace = spaces.some((s) => s.level === 'ORGANIZATION');
    return (
        <AuthShell
            title={hasOrganizationSpace ? 'Choisissez votre espace' : 'Choisissez votre agence'}
            description={hasOrganizationSpace
                ? `« ${organization.name} » : le récapitulatif de toutes les agences, ou une agence où vous avez un rôle.`
                : `Agences de « ${organization.name} » où vous avez un rôle comptable.`}
        >
            <div className="space-y-2">
                {spaces.map((space) => {
                    const role = spaceRole(space);
                    const roleLabel = role ? getRoleLabel(role) : null;
                    const isOrganization = space.level === 'ORGANIZATION';
                    const details = isOrganization
                        ? 'Toutes les agences'
                        : [space.agency.code, space.agency.city].filter(Boolean).join(' · ');
                    return (
                        <button
                            key={spaceKey(space)}
                            type="button"
                            onClick={() => finish(organization, space)}
                            className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 text-left hover:border-blue-400 hover:bg-blue-50 transition"
                        >
                            {isOrganization
                                ? <Layers className="h-5 w-5 text-blue-600 shrink-0" />
                                : <MapPin className="h-5 w-5 text-blue-600 shrink-0" />}
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-gray-900 truncate">
                                    {isOrganization ? "Récapitulatif de l'organisation" : space.agency.name}
                                </span>
                                <span className="block text-xs text-gray-500">
                                    {[roleLabel, details].filter(Boolean).join(' · ')}
                                </span>
                            </span>
                            {!isOrganization && space.agency.isHeadquarter && (
                                <span className="flex items-center gap-1 text-xs text-amber-700">
                                    <Star className="h-3.5 w-3.5" /> Siège
                                </span>
                            )}
                        </button>
                    );
                })}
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

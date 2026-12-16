"use client";

import { apiUrl } from '@/lib/api-base';
import { clearAccountingChoice } from '@/lib/accounting-choice';
import { clearUiState } from '@/lib/clear-ui-state';
import { useAccountingChoiceStore } from '@/hooks/use-accounting-choice-store';
import { extractAccountingRole } from '@/lib/accounting-role';
import {
    grantAuthorities,
    groupAccountingOrganizations,
    toAccountingAgencies,
    unwrapKernelData,
    type AccountingAgency,
    type AccountingOrganization,
    type AccountingOrganizations,
    type AccountingSpace,
    type KernelAgency,
    type KernelWorkspace,
} from '@/lib/sso-core';
import type { User } from '@/src/lib/models/User';

/**
 * Choix de l'espace de travail après la connexion : organisation (abonnée à
 * ACCOUNTING), puis récapitulatif de l'organisation ou agence, selon les rôles
 * comptables de la personne à chaque niveau. Organisations, agences et rôles sont
 * lus dans le Kernel, via le relais `/api/kernel/**` du backend.
 */

export const AGENCY_ID_KEY = 'agency_id';
export const AGENCY_NAME_KEY = 'agency_name';
/** Niveau de l'espace choisi : `ORGANIZATION` (récapitulatif) ou `AGENCY`. */
export const WORKSPACE_LEVEL_KEY = 'workspace_level';

function authHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = localStorage.getItem('auth_token');
    const tenantId = localStorage.getItem('tenant_id');
    return {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}),
        ...extra,
    };
}

async function kernelGet<T>(path: string, headers?: Record<string, string>): Promise<T | null> {
    const res = await fetch(apiUrl(path), { headers: authHeaders(headers), cache: 'no-store' });
    if (res.status === 401) {
        throw new Error('Votre session a expiré. Reconnectez-vous.');
    }
    if (!res.ok) {
        const body = await res.json().catch(() => null) as { message?: string } | null;
        throw new Error(body?.message || 'Le service Yowyob est indisponible. Réessayez plus tard.');
    }
    return unwrapKernelData<T>(await res.json());
}

/** Organisations abonnées où l'utilisateur a un rôle comptable, d'organisation ou d'agence. */
export async function fetchAccountingOrganizations(): Promise<AccountingOrganizations> {
    const workspaces = await kernelGet<KernelWorkspace[]>(
        '/api/kernel/auth/me/workspaces?serviceCode=ACCOUNTING',
    );
    return groupAccountingOrganizations(
        workspaces ?? [],
        (grant) => extractAccountingRole(grantAuthorities(grant)) !== null,
    );
}

/**
 * Agences actives d'une organisation, pour compléter les noms et écarter les agences
 * fermées. Une personne d'agence n'a pas forcément le droit de lire cette liste :
 * on renvoie alors null et on s'en tient à ce que disent ses rôles.
 */
export async function fetchOrganizationAgencies(organization: AccountingOrganization): Promise<AccountingAgency[] | null> {
    try {
        const agencies = await kernelGet<KernelAgency[]>(
            `/api/kernel/organizations/${encodeURIComponent(organization.organizationId)}/agencies`,
            { 'X-Organization-Id': organization.organizationId, 'X-Tenant-Id': organization.tenantId },
        );
        return toAccountingAgencies(agencies ?? []);
    } catch {
        return null;
    }
}

type KernelUserAccount = {
    id?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    businessActorId?: string;
};

/** Profil de l'utilisateur connecté (nom, email). */
export async function fetchCurrentUserProfile(): Promise<KernelUserAccount | null> {
    try {
        return await kernelGet<KernelUserAccount>('/api/kernel/users/me');
    } catch {
        // Le profil n'est qu'un affichage : son absence ne bloque pas la connexion.
        return null;
    }
}

/**
 * Enregistre l'espace choisi : tenant, organisation, agence éventuelle et utilisateur.
 * Les rôles enregistrés sont ceux du niveau choisi seulement : rôle d'organisation dans
 * le récapitulatif, rôle de l'agence dans une agence.
 */
export function applyWorkspaceSelection(params: {
    organization: AccountingOrganization;
    space: AccountingSpace;
    profile: KernelUserAccount | null;
    userId?: string | null;
}): User {
    const { organization, space, profile } = params;
    const agency: AccountingAgency | null = space.level === 'AGENCY' ? space.agency : null;
    const user: User = {
        id: profile?.id ?? params.userId ?? undefined,
        email: profile?.email,
        firstName: profile?.firstName || profile?.username,
        lastName: profile?.lastName,
        businessActorId: profile?.businessActorId,
        organizationId: organization.organizationId,
        roles: grantAuthorities(space.grant),
    };

    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('tenant_id', organization.tenantId);
    localStorage.setItem('organization_id', organization.organizationId);
    localStorage.setItem('organization_name', organization.name);
    localStorage.setItem(WORKSPACE_LEVEL_KEY, space.level);
    if (agency) {
        localStorage.setItem(AGENCY_ID_KEY, agency.agencyId);
        localStorage.setItem(AGENCY_NAME_KEY, agency.name);
    } else {
        localStorage.removeItem(AGENCY_ID_KEY);
        localStorage.removeItem(AGENCY_NAME_KEY);
    }

    // Nouvel espace : on repart d'un choix CG/CA et d'un état d'interface vierges.
    clearAccountingChoice();
    useAccountingChoiceStore.getState().clear();
    clearUiState();
    return user;
}

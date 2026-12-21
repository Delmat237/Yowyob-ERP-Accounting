/* Hand-written companion to the generated accounting client (même style que AccountingSetupService). */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';

export type AccountingPack = {
    code: string;
    name: string;
    zone: string;
    description: string;
    /** false : référentiel annoncé, contenu pas encore livré par le serveur. */
    available: boolean;
};

export type AccountingPackMode = 'COMPLETE' | 'RESET';

export type AccountingPackElement = {
    key: string;
    label: string;
    expected: number;
    present: number;
    required: boolean;
};

export type AccountingPackAction = {
    mode: AccountingPackMode;
    allowed: boolean;
    /** Pourquoi l'action est refusée, ou précision utile. */
    reason?: string | null;
};

export type AccountingPackState = {
    code: string;
    year: number;
    situation: 'NOT_INITIALIZED' | 'PARTIAL' | 'COMPLETE';
    entriesCount: number;
    customAccountsCount: number;
    elements: AccountingPackElement[];
    actions: AccountingPackAction[];
};

export type AccountingPackRequest = {
    mode: AccountingPackMode;
    year?: number;
    /** Code ISO du pays dont la TVA standard doit être créée. */
    tvaPays?: string;
};

type Wrapped<T> = { success?: boolean; message?: string; data?: T };

export class AccountingPackService {
    /** Référentiels comptables connus du serveur. */
    public static listPacks(): CancelablePromise<Wrapped<AccountingPack[]>> {
        return __request(OpenAPI, { method: 'GET', url: '/api/accounting/setup/packs' });
    }

    /** Ce que l'organisation possède déjà du pack, et les actions permises. */
    public static getState(code: string, year?: number): CancelablePromise<Wrapped<AccountingPackState>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/accounting/setup/packs/{code}',
            path: { code },
            query: { year },
        });
    }

    /** Installe ou complète le pack, ou ramène le plan au standard s'il n'y a aucune écriture. */
    public static apply(code: string, requestBody: AccountingPackRequest): CancelablePromise<Wrapped<AccountingPackState>> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/accounting/setup/packs/{code}/apply',
            path: { code },
            body: requestBody,
            mediaType: 'application/json',
        });
    }
}

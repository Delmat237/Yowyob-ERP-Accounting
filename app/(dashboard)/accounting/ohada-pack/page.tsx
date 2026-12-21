"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { AccountingPackPanel } from "@/components/accounting/accounting-pack-panel";
import { DataNotice } from "@/components/analytique/data-notice";
import { apiErrorMessage } from "@/lib/analytique/api-error";
import { AccountingPackService, type AccountingPack } from "@/src/lib2/services/AccountingPackService";

export default function AccountingPacksPage() {
    const [packs, setPacks] = useState<AccountingPack[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [selected, setSelected] = useState<AccountingPack | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const response = await AccountingPackService.listPacks();
            setPacks(response?.data ?? []);
        } catch (e) {
            setError(apiErrorMessage(e, "Impossible de charger les packs comptables."));
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <div className="mx-auto w-full max-w-4xl space-y-6 p-4">
            <header>
                <h1 className="text-2xl font-bold text-gray-900">Packs comptables</h1>
                <p className="mt-1 text-sm text-gray-600">
                    Un pack installe en une fois tout ce que demande un référentiel : plan de comptes, journaux, exercice,
                    périodes et opérations types.
                </p>
            </header>

            <div className="rounded-2xl border border-gray-200 bg-white p-6">
                {selected ? (
                    <AccountingPackPanel pack={selected} onBack={() => setSelected(null)} />
                ) : error ? (
                    <DataNotice message={error}>
                        <button onClick={() => void load()} className="ml-2 font-semibold underline">Réessayer</button>
                    </DataNotice>
                ) : !packs ? (
                    <div className="flex items-center gap-2 py-12 text-sm text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Chargement des packs…
                    </div>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {packs.map((pack) => (
                            <li key={pack.code}>
                                <button
                                    onClick={() => setSelected(pack)}
                                    disabled={!pack.available}
                                    className="flex w-full items-center gap-4 rounded-lg px-3 py-4 text-left enabled:hover:bg-gray-50 disabled:cursor-not-allowed"
                                >
                                    <span className="flex-1">
                                        <span className={pack.available ? "font-semibold text-gray-900" : "font-semibold text-gray-500"}>
                                            {pack.name}
                                        </span>
                                        <span className="block text-sm text-gray-500">{pack.zone}</span>
                                        <span className="mt-1 block text-sm text-gray-600">{pack.description}</span>
                                    </span>
                                    {pack.available
                                        ? <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" />
                                        : <span className="shrink-0 text-sm text-gray-500">Bientôt disponible</span>}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

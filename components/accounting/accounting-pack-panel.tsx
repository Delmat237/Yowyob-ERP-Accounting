"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Circle, Loader2, PackageCheck, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DataNotice } from "@/components/analytique/data-notice";
import { apiErrorMessage } from "@/lib/analytique/api-error";
import { writeCachedAccountingSetupComplete } from "@/lib/accounting-setup-complete";
import {
    AccountingPackService,
    type AccountingPack,
    type AccountingPackMode,
    type AccountingPackState,
} from "@/src/lib2/services/AccountingPackService";

const SITUATIONS: Record<AccountingPackState["situation"], { title: string; text: string; action: string }> = {
    NOT_INITIALIZED: {
        title: "Votre comptabilité n'est pas encore installée",
        text: "Le pack crée en une fois tout ce qui figure ci-dessous.",
        action: "Installer le pack",
    },
    PARTIAL: {
        title: "Votre comptabilité est installée en partie",
        text: "Le pack ajoute seulement ce qui manque. Vos comptes, journaux et écritures ne sont pas modifiés.",
        action: "Ajouter ce qui manque",
    },
    COMPLETE: {
        title: "Tout le pack est déjà installé",
        text: "Il ne manque rien pour cet exercice. Pour préparer un autre exercice, changez l'année.",
        action: "Ajouter ce qui manque",
    },
};

function exercicesProposes(): number[] {
    const current = new Date().getFullYear();
    return [current + 1, current, current - 1, current - 2];
}

interface AccountingPackPanelProps {
    pack: AccountingPack;
    onBack: () => void;
}

export function AccountingPackPanel({ pack, onBack }: AccountingPackPanelProps) {
    const [year, setYear] = useState(() => new Date().getFullYear());
    const [state, setState] = useState<AccountingPackState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [withVat, setWithVat] = useState(false);
    const [running, setRunning] = useState<AccountingPackMode | null>(null);
    const [confirmReset, setConfirmReset] = useState(false);
    const lastRequest = useRef(0);

    const load = useCallback(async () => {
        const request = ++lastRequest.current;
        setState(null);
        setError(null);
        try {
            const response = await AccountingPackService.getState(pack.code, year);
            // Une réponse tardive pour une autre année ne doit pas remplacer celle affichée.
            if (request === lastRequest.current) setState(response?.data ?? null);
        } catch (e) {
            if (request === lastRequest.current) {
                setError(apiErrorMessage(e, "Impossible de lire l'état de votre comptabilité."));
            }
        }
    }, [pack.code, year]);

    useEffect(() => {
        void load();
    }, [load]);

    const apply = async (mode: AccountingPackMode) => {
        setRunning(mode);
        try {
            const response = await AccountingPackService.apply(pack.code, {
                mode,
                year,
                tvaPays: withVat ? "CM" : undefined,
            });
            const next = response?.data ?? null;
            if (next) {
                setState(next);
                if (next.situation === "COMPLETE" && next.year === new Date().getFullYear()) {
                    writeCachedAccountingSetupComplete(true, localStorage.getItem("organization_id"));
                }
            } else {
                await load();
            }
            setWithVat(false);
            toast.success(mode === "RESET" ? "Le plan comptable est revenu au standard." : `Pack ${pack.name} installé.`);
        } catch (e) {
            toast.error(apiErrorMessage(e, "Le pack n'a pas pu être installé. Rien n'a été modifié."));
        } finally {
            setRunning(null);
        }
    };

    const complete = state?.actions.find((a) => a.mode === "COMPLETE");
    const reset = state?.actions.find((a) => a.mode === "RESET");
    const situation = state ? SITUATIONS[state.situation] : null;
    const taxesCount = state?.elements.find((e) => e.key === "taxes")?.present ?? 0;
    const nothingToAdd = state?.situation === "COMPLETE" && !withVat;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" onClick={onBack} disabled={running !== null} aria-label="Retour aux packs">
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">{pack.name}</h2>
                        <p className="text-sm text-gray-500">{pack.zone}</p>
                    </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-600">
                    Exercice
                    <select
                        value={year}
                        onChange={(e) => setYear(Number(e.target.value))}
                        disabled={running !== null}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                    >
                        {exercicesProposes().map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                </label>
            </div>

            {error && (
                <DataNotice message={error}>
                    <button onClick={() => void load()} className="ml-2 font-semibold underline">Réessayer</button>
                </DataNotice>
            )}

            {!state && !error && (
                <div className="flex items-center gap-2 py-12 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Lecture de votre comptabilité…
                </div>
            )}

            {state && situation && (
                <>
                    <div>
                        <h3 className="font-semibold text-gray-900">{situation.title}</h3>
                        <p className="mt-1 text-sm text-gray-600">{situation.text}</p>
                    </div>

                    <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                        {state.elements.map((element) => {
                            const done = element.required
                                ? element.expected > 0 && element.present >= element.expected
                                : element.present > 0;
                            return (
                                <li key={element.key} className="flex items-center gap-3 px-4 py-3 text-sm">
                                    {done
                                        ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
                                        : <Circle className="h-5 w-5 shrink-0 text-gray-300" />}
                                    <span className="flex-1 text-gray-800">
                                        {element.label}
                                        {!element.required && <span className="text-gray-400"> (facultatif)</span>}
                                    </span>
                                    <span className="tabular-nums text-gray-500">
                                        {element.required ? `${element.present} sur ${element.expected}` : element.present}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>

                    {state.customAccountsCount > 0 && (
                        <p className="text-sm text-gray-600">
                            Vous avez aussi {state.customAccountsCount} compte(s) hors du plan standard, actifs ou non.
                        </p>
                    )}

                    <label className="flex items-start gap-3 text-sm text-gray-700">
                        <Checkbox
                            checked={withVat}
                            onCheckedChange={(checked) => setWithVat(checked === true)}
                            disabled={running !== null}
                            className="mt-0.5"
                        />
                        <span>
                            Ajouter la TVA du Cameroun (19,25 %)
                            <span className="block text-gray-500">
                                {taxesCount > 0 ? "Elle n'est pas recréée si elle existe déjà. " : ""}
                                Pour un autre pays, créez votre taux dans <Link href="/accounting/taxes" className="underline">Taxes</Link>.
                            </span>
                        </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button
                            onClick={() => void apply("COMPLETE")}
                            disabled={running !== null || !complete?.allowed || nothingToAdd}
                        >
                            {running === "COMPLETE"
                                ? <Loader2 className="h-4 w-4 animate-spin" />
                                : <PackageCheck className="h-4 w-4" />}
                            {situation.action}
                        </Button>
                        {complete && !complete.allowed && complete.reason && (
                            <p className="text-sm text-amber-800">{complete.reason}</p>
                        )}
                    </div>

                    {state.situation !== "NOT_INITIALIZED" && (
                        <section className="space-y-4 border-t border-gray-100 pt-6">
                            <h3 className="font-semibold text-gray-900">Autres possibilités</h3>
                            <div className="space-y-2">
                                <p className="text-sm font-medium text-gray-800">Revenir au plan standard</p>
                                <p className="text-sm text-gray-600">
                                    {reset?.allowed
                                        ? "Les comptes que vous avez ajoutés et qui ne servent pas sont désactivés, et les comptes standard retrouvent leur nom d'origine."
                                        : reset?.reason}
                                </p>
                                {reset?.allowed && (
                                    <Button variant="outline" onClick={() => setConfirmReset(true)} disabled={running !== null}>
                                        {running === "RESET"
                                            ? <Loader2 className="h-4 w-4 animate-spin" />
                                            : <RotateCcw className="h-4 w-4" />}
                                        Revenir au plan standard
                                    </Button>
                                )}
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-medium text-gray-800">Changer de référentiel</p>
                                <p className="text-sm text-gray-600">
                                    Un exercice garde le même référentiel du début à la fin. Le changement se prépare pour un
                                    nouvel exercice, lorsque l'autre pack sera disponible.
                                </p>
                            </div>
                        </section>
                    )}
                </>
            )}

            <ConfirmationDialog
                isOpen={confirmReset}
                onClose={() => setConfirmReset(false)}
                onConfirm={() => {
                    setConfirmReset(false);
                    void apply("RESET");
                }}
                title="Revenir au plan standard ?"
                description="Vos comptes personnalisés non utilisés seront désactivés (vous pourrez les réactiver) et les noms standard remplaceront ceux que vous avez modifiés."
            />
        </div>
    );
}

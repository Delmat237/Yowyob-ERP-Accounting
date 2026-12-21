"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileClock, Plus, Download, ShieldCheck, Search } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import { useAnalytiqueCompose } from "@/hooks/use-analytique-compose";
import { useAutoRefresh, type AutoRefreshOptions } from "@/hooks/use-auto-refresh";
import { useEcrituresAnalytiquesApi } from "@/hooks/use-ecritures-analytiques-api";
import { useAnalytiqueConfigApi } from "@/hooks/use-analytique-config-api";
import { useControleBudgetaireData } from "@/hooks/use-controle-budgetaire-data";
import type { EcritureAnalytique } from "@/lib/analytique/ecriture-analytique";
import { formatMontantSigne } from "@/lib/analytique/ecriture-lignes";
import { useCentresAnalyseApi } from "@/hooks/use-centres-analyse-api";
import { useComptesAnalytiquesApi } from "@/hooks/use-comptes-analytiques-api";
import { useJournauxAnalytiquesApi } from "@/hooks/use-journaux-analytiques-api";
import { usePeriodesAnalytiquesAlignees } from "@/hooks/use-periodes-analytiques-alignees";
import {
    EcritureAnalytiqueForm,
    type EcritureAnalytiqueFormData,
} from "@/components/analytique/ecriture-analytique-form";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";
import { DataNotice } from "@/components/analytique/data-notice";
import { reportFailure } from "@/lib/analytique/report-failure";
import { cn } from "@/lib/utils";

const STATUT_STYLE: Record<EcritureAnalytique["statut"], string> = {
    BROUILLON: "bg-amber-100 text-amber-800",
    VALIDEE: "bg-emerald-100 text-emerald-800",
    REJETEE: "bg-rose-100 text-rose-800",
};

/** Les brouillons importés sont visibles uniquement sur la page de validation. */
function isVisibleOnEcrituresPage(e: EcritureAnalytique): boolean {
    return !(e.origine === "IMPORT_CG" && e.statut === "BROUILLON");
}

export default function EcrituresAnalytiquesPage() {
    const router = useRouter();
    const {
        ecritures,
        loading,
        error,
        reload,
        createEcriture,
        importCg,
    } = useEcrituresAnalytiquesApi();
    const { config: analytiqueConfig } = useAnalytiqueConfigApi();
    const { centres } = useCentresAnalyseApi();
    const { comptes } = useComptesAnalytiquesApi();
    const { journaux } = useJournauxAnalytiquesApi();
    const { periodes } = usePeriodesAnalytiquesAlignees();
    useControleBudgetaireData();
    const [search, setSearch] = useState("");
    const [importActive, setImportActive] = useState(false);
    const [importing, setImporting] = useState(false);
    const { openForm, closeForm } = useAnalytiqueCompose();

    const refresh = useCallback(
        (options?: AutoRefreshOptions) => {
            if (!options?.silent) {
                setImportActive(analytiqueConfig.importComptabiliteGeneraleActive);
            }
            void reload();
        },
        [reload, analytiqueConfig.importComptabiliteGeneraleActive],
    );

    useEffect(() => {
        refresh();
    }, [refresh]);

    useAutoRefresh(refresh, [refresh]);

    const visibleEcritures = ecritures.filter(isVisibleOnEcrituresPage);
    const filtered = visibleEcritures.filter(
        (e) =>
            e.numeroPiece.toLowerCase().includes(search.toLowerCase()) ||
            e.libelleOperation.toLowerCase().includes(search.toLowerCase()),
    );

    const handleSaveManual = (data: EcritureAnalytiqueFormData) => {
        createEcriture({ ...data, origine: "MANUELLE" })
            .then(closeForm)
            .catch(reportFailure("Impossible d'enregistrer l'écriture analytique."));
    };

    const openManualForm = () => {
        openForm(
            "Nouvelle écriture analytique",
            <EcritureAnalytiqueForm
                numerosExistants={ecritures.map((e) => e.numeroPiece)}
                onCancel={closeForm}
                onSubmit={handleSaveManual}
            />,
        );
    };

    const handleImportCG = async () => {
        setImporting(true);
        try {
            const { created, ignored, errors } = await importCg();
            refresh();
            if (errors.length > 0) {
                toast.warning("Import partiel", {
                    description: errors.slice(0, 2).join(" — "),
                });
            }
            if (created.length === 0) {
                toast.info("Aucune nouvelle ligne incorporable à importer.", {
                    description:
                        ignored > 0
                            ? `${ignored} ligne(s) non incorporable(s) ignorée(s).`
                            : "Les flux de la comptabilité générale ont déjà été importés.",
                });
            } else {
                toast.success(`${created.length} écriture(s) importée(s)`, {
                    description: "Redirection vers la validation…",
                });
                router.push("/analytique/ecritures/validation");
            }
        } catch (error: unknown) {
            reportFailure("Impossible d'importer depuis la comptabilité générale.")(error);
        } finally {
            setImporting(false);
        }
    };

    if (loading && ecritures.length === 0) {
        return <CustomPageLoader message="Chargement des écritures analytiques..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <FileClock className="h-7 w-7 text-primary" />
                        Écritures analytiques
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Saisie manuelle toujours disponible. L&apos;import depuis la comptabilité générale
                        s&apos;active dans la configuration globale.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link
                        href="/analytique/ecritures/validation"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-secondary"
                    >
                        <ShieldCheck className="h-4 w-4" /> Validation
                    </Link>
                    <button
                        type="button"
                        onClick={openManualForm}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90"
                    >
                        <Plus className="h-4 w-4" /> Nouvelle écriture
                    </button>
                    {importActive && (
                        <button
                            type="button"
                            onClick={handleImportCG}
                            disabled={importing}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
                        >
                            <Download className={cn("h-4 w-4", importing && "animate-pulse")} />
                            Importer maintenant
                        </button>
                    )}
                </div>
            </div>

            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                    className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-xl bg-card"
                    placeholder="Rechercher par n° pièce ou libellé…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-left text-xs text-muted-foreground border-b border-border bg-muted/30">
                            <th className="px-4 py-3 font-medium">N° Pièce</th>
                            <th className="px-4 py-3 font-medium">Date</th>
                            <th className="px-4 py-3 font-medium">Libellé</th>
                            <th className="px-4 py-3 font-medium">Journal</th>
                            <th className="px-4 py-3 font-medium text-right">Montant</th>
                            <th className="px-4 py-3 font-medium">Imputations</th>
                            <th className="px-4 py-3 font-medium">Origine</th>
                            <th className="px-4 py-3 font-medium">Statut</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                                    Aucune écriture affichée. Créez une saisie manuelle ou importez
                                    depuis la comptabilité générale (validation).
                                </td>
                            </tr>
                        ) : (
                            filtered.map((e) => {
                                const journal = journaux.find((j) => j.id === e.journalId);
                                const nature = comptes.find((c) => c.id === e.natureChargeId);
                                const centre = centres.find((c) => c.id === e.centreDestinationId);
                                const periode = periodes.find((p) => p.id === e.exerciceAnalytiqueId);
                                return (
                                    <tr key={e.id} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                                        <td className="px-4 py-3 font-mono text-xs font-semibold">{e.numeroPiece}</td>
                                        <td className="px-4 py-3">{e.dateEffet}</td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium">{e.libelleOperation}</p>
                                            <p className="text-[10px] text-muted-foreground">
                                                {nature?.numero ?? "nature non reliée"} → {centre?.libelle ?? "centre supprimé"}
                                                {periode ? ` · ${periode.libelle}` : ""}
                                            </p>
                                        </td>
                                        <td className="px-4 py-3 text-xs">{journal?.code ?? "—"}</td>
                                        <td className="px-4 py-3 text-right font-mono">{formatCurrency(e.montant)}</td>
                                        <td className="px-4 py-3 text-xs">
                                            {e.lignes?.length > 1 ? (
                                                <div className="space-y-0.5">
                                                    {e.lignes.map((l, i) => (
                                                        <p key={i} className="font-mono text-[10px]">
                                                            {formatMontantSigne(l.montant)}
                                                        </p>
                                                    ))}
                                                </div>
                                            ) : (
                                                formatMontantSigne(e.montant)
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            {e.origine === "IMPORT_CG" ? "Import comptabilité générale" : "Manuelle"}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={cn(
                                                    "text-[10px] font-bold px-2 py-0.5 rounded-full",
                                                    STATUT_STYLE[e.statut],
                                                )}
                                            >
                                                {e.statut}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

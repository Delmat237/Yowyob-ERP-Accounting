"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
    prochainNumeroPiece,
    journalAfficheCentreSource,
    journalCentreSourceObligatoire,
    type EcritureAnalytique,
} from "@/lib/analytique/ecriture-analytique";
import { useCentresAnalyseApi } from "@/hooks/use-centres-analyse-api";
import { useComptesAnalytiquesApi } from "@/hooks/use-comptes-analytiques-api";
import { useJournauxAnalytiquesApi } from "@/hooks/use-journaux-analytiques-api";
import { usePeriodesAnalytiquesAlignees } from "@/hooks/use-periodes-analytiques-alignees";
import { controlerBudgetEcriture } from "@/lib/analytique/controle-budgetaire";
import { buildLignesImputation, formatMontantSigne } from "@/lib/analytique/ecriture-lignes";
import { ComposeFormShell } from "@/components/analytique/compose-form-shell";
import { cn } from "@/lib/utils";

export type EcritureAnalytiqueFormData = Omit<
    EcritureAnalytique,
    "id" | "statut" | "origine" | "createdAt" | "validatedAt" | "rejectReason" | "ligneCGRef" | "lignes"
>;

interface EcritureAnalytiqueFormProps {
    /** Numéros déjà utilisés, pour proposer le suivant. */
    numerosExistants: string[];
    onCancel: () => void;
    onSubmit: (data: EcritureAnalytiqueFormData) => void;
}

/** Seuls les choix faits par l'utilisateur sont gardés ; le reste vient des listes du serveur. */
interface Saisie {
    journalId?: string;
    dateEffet: string;
    numeroPiece?: string;
    libelleOperation: string;
    centreSourceId?: string;
    centreDestinationId: string;
    natureChargeId: string;
    montant: number;
    quantiteUO?: number;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
    return (
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2">
            {children}
        </h3>
    );
}

const fieldClass =
    "mt-1 w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none";

export function EcritureAnalytiqueForm({ numerosExistants, onCancel, onSubmit }: EcritureAnalytiqueFormProps) {
    const { journaux, loading: loadingJournaux } = useJournauxAnalytiquesApi();
    const { centres, loading: loadingCentres } = useCentresAnalyseApi();
    const { comptes, loading: loadingComptes } = useComptesAnalytiquesApi();
    const { periodes, exercices, loading: loadingPeriodes } = usePeriodesAnalytiquesAlignees();

    const [form, setForm] = useState<Saisie>({
        dateEffet: new Date().toISOString().slice(0, 10),
        libelleOperation: "",
        centreDestinationId: "",
        natureChargeId: "",
        montant: 0,
    });

    const journauxActifs = journaux.filter((j) => j.actif);
    const centresActifs = centres.filter((c) => c.actif);
    const natures = comptes
        .filter((c) => c.actif)
        .sort((a, b) => a.numero.localeCompare(b.numero, "fr", { numeric: true }));

    const journal =
        journauxActifs.find((j) => j.id === form.journalId) ??
        journauxActifs.find((j) => j.exigenceCentreSource === "DESACTIVEE") ??
        journauxActifs[0];
    const showCentreSource = journal ? journalAfficheCentreSource(journal) : false;
    const centreSourceRequired = journal ? journalCentreSourceObligatoire(journal) : false;
    const centreSourceId = showCentreSource ? form.centreSourceId : undefined;

    // La période découle de la date : impossible d'imputer mars avec une date d'avril.
    const periode = periodes.find((p) => p.dateDebut <= form.dateEffet && form.dateEffet <= p.dateFin);
    const periodeOuverte = !!periode && periode.statut !== "CLOTURE";
    const exercice = exercices.find((e) => e.id === periode?.exerciceId);

    const annee = Number(form.dateEffet.slice(0, 4)) || new Date().getFullYear();
    const numeroPiece = form.numeroPiece ?? prochainNumeroPiece(numerosExistants, annee);

    const centreDestination = centresActifs.find((c) => c.id === form.centreDestinationId);
    const nature = natures.find((n) => n.id === form.natureChargeId);
    const uniteOeuvreCentre = centreDestination?.uniteOeuvre;

    const centreLabel = (id: string) => {
        const centre = centres.find((c) => c.id === id);
        return centre ? `${centre.code} - ${centre.libelle}` : "centre à choisir";
    };

    const data: EcritureAnalytiqueFormData = {
        journalId: journal?.id ?? "",
        dateEffet: form.dateEffet,
        numeroPiece,
        libelleOperation: form.libelleOperation,
        centreSourceId,
        centreDestinationId: form.centreDestinationId,
        axeId: form.centreDestinationId,
        exerciceAnalytiqueId: periode?.id ?? "",
        natureChargeId: form.natureChargeId,
        montant: form.montant,
        quantiteUO: form.quantiteUO,
    };

    const lignesPreview =
        form.montant > 0 && form.centreDestinationId
            ? buildLignesImputation({ ...data, libelleOperation: data.libelleOperation || "Opération" })
            : [];

    const controleBudget = useMemo(
        () =>
            periode && form.centreDestinationId && form.natureChargeId
                ? controlerBudgetEcriture({
                      centreDestinationId: form.centreDestinationId,
                      natureChargeId: form.natureChargeId,
                      compteCG: nature?.compteCGMiroir,
                      periodeId: periode.id,
                      exerciceId: periode.exerciceId,
                      periodeIdsExercice: periodes
                          .filter((p) => p.exerciceId === periode.exerciceId)
                          .map((p) => p.id),
                      montantAjoute: form.montant,
                      centreDestinationLibelle: centreDestination?.libelle,
                      periodeLibelle: periode.libelle,
                      natureChargeLibelle: nature?.libelle,
                  })
                : null,
        [
            periode,
            periodes,
            form.centreDestinationId,
            form.natureChargeId,
            form.montant,
            centreDestination?.libelle,
            nature?.compteCGMiroir,
            nature?.libelle,
        ],
    );

    const valid =
        !!journal &&
        periodeOuverte &&
        !!numeroPiece.trim() &&
        !!form.libelleOperation.trim() &&
        !!form.centreDestinationId &&
        !!form.natureChargeId &&
        form.montant > 0 &&
        (!centreSourceRequired || !!centreSourceId) &&
        centreSourceId !== form.centreDestinationId;

    if (loadingJournaux || loadingCentres || loadingComptes || loadingPeriodes) {
        return (
            <div className="flex h-full items-center justify-center gap-2 bg-white p-12 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement des journaux, centres et comptes…
            </div>
        );
    }

    const manques = [
        journauxActifs.length === 0 && { href: "/analytique/journaux", label: "un journal analytique" },
        centresActifs.length === 0 && { href: "/analytique/centres", label: "un centre d'analyse" },
        natures.length === 0 && { href: "/analytique/comptes-analytiques", label: "un compte analytique" },
    ].filter((m): m is { href: string; label: string } => !!m);

    if (manques.length > 0) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-4 bg-white p-12 text-center">
                <AlertTriangle className="h-8 w-8 text-amber-500" />
                <p className="text-sm font-semibold text-slate-800">
                    Avant de saisir une écriture analytique, il vous faut :
                </p>
                <ul className="space-y-2 text-sm">
                    {manques.map((m) => (
                        <li key={m.href}>
                            <Link href={m.href} onClick={onCancel} className="text-blue-700 underline">
                                {m.label}
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    return (
        <ComposeFormShell
            onCancel={onCancel}
            onSubmit={() => onSubmit(data)}
            submitLabel="Enregistrer en brouillon"
            disabled={!valid}
        >
            <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                    <p className="text-sm font-semibold text-slate-800">
                        Saisie d&apos;une écriture analytique autonome
                    </p>
                </div>

                <div className="p-4 space-y-6">
                    <div className="space-y-4">
                        <SectionTitle>Contexte général</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-medium text-slate-700">Journal *</label>
                                <select
                                    className={fieldClass}
                                    value={journal?.id ?? ""}
                                    onChange={(e) => setForm({ ...form, journalId: e.target.value })}
                                >
                                    {journauxActifs.map((j) => (
                                        <option key={j.id} value={j.id}>
                                            {j.code} — {j.libelle}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-700">Date d&apos;effet *</label>
                                <input
                                    type="date"
                                    className={fieldClass}
                                    value={form.dateEffet}
                                    onChange={(e) => setForm({ ...form, dateEffet: e.target.value })}
                                />
                                <p
                                    className={cn(
                                        "text-xs mt-1",
                                        periodeOuverte ? "text-slate-500" : "text-rose-600 font-medium",
                                    )}
                                >
                                    {!periode
                                        ? "Aucune période comptable ne couvre cette date."
                                        : periodeOuverte
                                          ? `Période : ${periode.libelle}${exercice?.libelle ? ` (${exercice.libelle})` : ""}`
                                          : `La période ${periode.libelle} est clôturée.`}
                                </p>
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-700">N° Pièce *</label>
                                <input
                                    className={fieldClass}
                                    value={numeroPiece}
                                    onChange={(e) => setForm({ ...form, numeroPiece: e.target.value })}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="text-sm font-medium text-slate-700">Libellé opération *</label>
                                <input
                                    className={fieldClass}
                                    value={form.libelleOperation}
                                    onChange={(e) => setForm({ ...form, libelleOperation: e.target.value })}
                                    placeholder="Ex : Électricité de l'atelier, facture de mars"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SectionTitle>Orientation des flux</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {showCentreSource && (
                                <div>
                                    <label className="text-sm font-medium text-slate-700">
                                        Centre d&apos;analyse source{centreSourceRequired ? " *" : ""}
                                    </label>
                                    <select
                                        className={fieldClass}
                                        value={form.centreSourceId ?? ""}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                centreSourceId: e.target.value || undefined,
                                            })
                                        }
                                    >
                                        <option value="">
                                            {centreSourceRequired
                                                ? "Sélectionner le centre cédant…"
                                                : "— Aucun —"}
                                        </option>
                                        {centresActifs.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {centreLabel(c.id)}
                                            </option>
                                        ))}
                                    </select>
                                    <p className="text-[10px] text-muted-foreground mt-1">
                                        Centre qui cède sa charge ({journal?.libelle}).
                                    </p>
                                </div>
                            )}
                            <div className={cn(!showCentreSource && "md:col-span-2")}>
                                <label className="text-sm font-medium text-slate-700">
                                    Centre destination *
                                </label>
                                <select
                                    className={fieldClass}
                                    value={form.centreDestinationId}
                                    onChange={(e) => setForm({ ...form, centreDestinationId: e.target.value })}
                                >
                                    <option value="">Choisir le centre…</option>
                                    {centresActifs.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {centreLabel(c.id)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {!!centreSourceId && centreSourceId === form.centreDestinationId && (
                                <p className="md:col-span-2 text-xs font-medium text-rose-600">
                                    Le centre source et le centre destination doivent être différents.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SectionTitle>Imputation financière</SectionTitle>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className="text-sm font-medium text-slate-700">Nature de charge *</label>
                                <select
                                    className={fieldClass}
                                    value={form.natureChargeId}
                                    onChange={(e) => setForm({ ...form, natureChargeId: e.target.value })}
                                >
                                    <option value="">Choisir le compte analytique…</option>
                                    {natures.map((n) => (
                                        <option key={n.id} value={n.id}>
                                            {n.numero} — {n.libelle}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-700">Montant (XAF) *</label>
                                <input
                                    type="number"
                                    min={0}
                                    className={fieldClass}
                                    value={form.montant || ""}
                                    onChange={(e) =>
                                        setForm({ ...form, montant: parseFloat(e.target.value) || 0 })
                                    }
                                />
                            </div>
                            <div>
                                <label className="text-sm font-medium text-slate-700">
                                    Quantité en unité d&apos;œuvre
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    className={fieldClass}
                                    value={form.quantiteUO ?? ""}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            quantiteUO: e.target.value ? parseFloat(e.target.value) : undefined,
                                        })
                                    }
                                />
                                <p className="text-xs text-slate-500 mt-1">
                                    {uniteOeuvreCentre
                                        ? `Facultatif. Unité du centre : ${uniteOeuvreCentre}.`
                                        : "Facultatif. Ce centre n'a pas encore d'unité d'œuvre."}
                                </p>
                            </div>
                        </div>
                    </div>

                    {controleBudget?.alerte && (
                        <div
                            className={cn(
                                "flex gap-3 rounded-xl border p-3 text-sm",
                                controleBudget.depassement
                                    ? "border-rose-200 bg-rose-50 text-rose-800"
                                    : "border-amber-200 bg-amber-50 text-amber-800",
                            )}
                        >
                            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold">
                                    {controleBudget.depassement
                                        ? "Alerte — dépassement budgétaire"
                                        : "Alerte — seuil budgétaire franchi"}
                                </p>
                                <p className="text-xs mt-1 opacity-90">{controleBudget.message}</p>
                            </div>
                        </div>
                    )}

                    {lignesPreview.length > 0 && (
                        <div className="rounded-xl border border-slate-200 overflow-hidden">
                            <div className="bg-slate-50 px-3 py-2 border-b text-xs font-semibold text-slate-600">
                                Aperçu des lignes d&apos;imputation
                            </div>
                            <div className="divide-y divide-slate-100">
                                {lignesPreview.map((l, i) => (
                                    <div
                                        key={i}
                                        className="flex items-center justify-between px-3 py-2 text-sm"
                                    >
                                        <span className="text-muted-foreground">{centreLabel(l.centreId)}</span>
                                        <span
                                            className={cn(
                                                "font-mono font-semibold",
                                                l.montant < 0 ? "text-rose-600" : "text-emerald-600",
                                            )}
                                        >
                                            {formatMontantSigne(l.montant)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </ComposeFormShell>
    );
}

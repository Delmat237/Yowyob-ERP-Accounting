"use client";

import { useState, useEffect } from "react";
import {
    FicheCoutStandard, LigneCoutStandard, ComposanteCout,
    type CentreAnalyse,
    type PeriodeAnalytique,
    type PlanAnalytique,
} from "@/lib/analytique/types";
import { useCentresAnalyseApi } from "@/hooks/use-centres-analyse-api";
import { useCoutsStandardsApi } from "@/hooks/use-couts-standards-api";
import { usePeriodesAnalytiquesAlignees } from "@/hooks/use-periodes-analytiques-alignees";
import { formatCurrency } from "@/lib/utils";
import {
    Plus, Pencil, Trash2, AlertTriangle,
    Copy, Lock, CheckCircle2, ChevronDown, ChevronRight,
} from "lucide-react";
import { FloatingModal } from "@/components/ui/floating-modal";
import { ConfirmDialog } from "@/components/analytique/confirm-dialog";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";
import { DataNotice } from "@/components/analytique/data-notice";
import { plansFromExercices } from "@/lib/analytique/plans-analytiques";

const COMPOSANTE_CONFIG: Record<ComposanteCout, { label: string; color: string }> = {
    MATIERES: { label: "Matières", color: "bg-cyan-50 text-cyan-700 border-cyan-200" },
    MOD: { label: "M.O.D", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    CHARGES_INDIRECTES: { label: "Charges Indirectes", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

// ─── Modal ligne de coût standard ────────────────────────────────────────────
function LigneModal({
    initial, centres, onClose, onSave,
}: {
    initial?: Partial<LigneCoutStandard>;
    centres: CentreAnalyse[];
    onClose: () => void;
    onSave: (d: LigneCoutStandard) => Promise<unknown>;
}) {
    const [form, setForm] = useState<Partial<LigneCoutStandard>>({
        composante: "MATIERES", libelle: "", quantiteStandard: 0, coutUnitaireStandard: 0, ...initial,
    });

    const total = (form.quantiteStandard ?? 0) * (form.coutUnitaireStandard ?? 0);
    const valid = !!form.libelle?.trim() && (form.quantiteStandard ?? 0) > 0 && (form.coutUnitaireStandard ?? 0) > 0
        && (form.composante !== "CHARGES_INDIRECTES" || !!form.centreId);

    return (
        <FloatingModal
            title={initial?.id ? "Modifier la ligne" : "Nouvelle composante"}
            onClose={onClose}
            footer={
                <div className="flex justify-end gap-3 px-6 py-4">
                    <button onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-slate-300 hover:bg-slate-50">Annuler</button>
                    <button disabled={!valid}
                        onClick={() => {
                            onSave({
                                id: form.id ?? `l-${Date.now()}`,
                                composante: form.composante!,
                                centreId: form.centreId,
                                centreLibelle: form.centreLibelle,
                                libelle: form.libelle!,
                                quantiteStandard: form.quantiteStandard!,
                                coutUnitaireStandard: form.coutUnitaireStandard!,
                                coutStandardTotal: total,
                                activiteNormale: form.activiteNormale,
                            }).then(onClose).catch(() => undefined);
                        }}
                        className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white hover:bg-blue-700 font-medium disabled:opacity-50">
                        {initial?.id ? "Enregistrer" : "Ajouter"}
                    </button>
                </div>
            }
        >
            <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium">Composante *</label>
                        <div className="mt-1 flex gap-2">
                            {(["MATIERES", "MOD", "CHARGES_INDIRECTES"] as ComposanteCout[]).map((c) => (
                                <button key={c} type="button" onClick={() => setForm((f) => ({ ...f, composante: c, centreId: undefined, centreLibelle: undefined }))}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${form.composante === c ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-secondary"}`}>
                                    {COMPOSANTE_CONFIG[c].label}
                                </button>
                            ))}
                        </div>
                    </div>
                    {form.composante === "CHARGES_INDIRECTES" && (
                        <div>
                            <label className="text-sm font-medium">Centre d&apos;analyse *</label>
                            <select className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.centreId ?? ""}
                                onChange={(e) => {
                                    const c = centres.find((x) => x.id === e.target.value);
                                    setForm({ ...form, centreId: e.target.value, centreLibelle: c?.libelle });
                                }}>
                                <option value="">— Sélectionner —</option>
                                {centres.filter((c) => c.actif).map((c) => (
                                    <option key={c.id} value={c.id}>{c.libelle}</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="text-sm font-medium">Libellé *</label>
                        <input className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                            placeholder="Ex: Matières premières — norme 4,5 kg/u"
                            value={form.libelle ?? ""} onChange={(e) => setForm({ ...form, libelle: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-sm font-medium">Quantité standard *</label>
                            <input type="number" min={0} step={0.01}
                                className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.quantiteStandard ?? 0} onChange={(e) => setForm({ ...form, quantiteStandard: Number(e.target.value) })} />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Coût unitaire std (FCFA) *</label>
                            <input type="number" min={0}
                                className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.coutUnitaireStandard ?? 0} onChange={(e) => setForm({ ...form, coutUnitaireStandard: Number(e.target.value) })} />
                        </div>
                    </div>
                    {form.composante === "CHARGES_INDIRECTES" && (
                        <div>
                            <label className="text-sm font-medium">Activité normale (unité d&apos;œuvre)</label>
                            <input type="number" min={0}
                                className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                placeholder="Ex: 1000 H.Mod"
                                value={form.activiteNormale ?? ""} onChange={(e) => setForm({ ...form, activiteNormale: Number(e.target.value) })} />
                            <p className="text-xs text-muted-foreground mt-1">Pour les centres à imputation rationnelle.</p>
                        </div>
                    )}
                    {total > 0 && (
                        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex justify-between items-center">
                            <span className="text-xs font-semibold text-indigo-700">Coût standard total (calculé)</span>
                            <span className="font-mono font-bold text-indigo-700">{formatCurrency(total)}</span>
                        </div>
                    )}
                </div>
        </FloatingModal>
    );
}

// ─── Modal fiche principale ───────────────────────────────────────────────────
function FicheModal({
    initial, periodes, plans, onClose, onSave,
}: {
    initial?: Partial<FicheCoutStandard>;
    periodes: PeriodeAnalytique[];
    plans: PlanAnalytique[];
    onClose: () => void;
    onSave: (d: FicheCoutStandard) => Promise<unknown>;
}) {
    const defaultPeriode =
        periodes.find((p) => p.statut === "OUVERT") ??
        periodes.find((p) => p.statut === "EN_COURS") ??
        periodes[0];
    const defaultPlan = plans.find((p) => p.statut === "ACTIF") ?? plans[0];

    const [form, setForm] = useState<Partial<FicheCoutStandard>>({
        produitCode: "", produitLibelle: "", periodeRefId: defaultPeriode?.id ?? "",
        planAnalytiqueId: defaultPlan?.id ?? "", lignes: [], periodeCommencee: false, ...initial,
    });

    const valid = !!form.produitCode?.trim() && !!form.produitLibelle?.trim() && !!form.periodeRefId && !!form.planAnalytiqueId;
    const periodeBloquee = form.periodeCommencee;

    return (
        <FloatingModal
            title={initial?.id ? "Modifier la fiche" : "Nouvelle fiche de coût standard"}
            onClose={onClose}
            footer={
                <div className="flex justify-end gap-3 px-6 py-4">
                    <button onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-slate-300 hover:bg-slate-50">Annuler</button>
                    {!periodeBloquee && (
                        <button disabled={!valid}
                            onClick={() => {
                                onSave({
                                    id: form.id ?? `fcs-${Date.now()}`,
                                    produitCode: form.produitCode!, produitLibelle: form.produitLibelle!,
                                    periodeRefId: form.periodeRefId!, planAnalytiqueId: form.planAnalytiqueId!,
                                    lignes: form.lignes ?? [], periodeCommencee: false,
                                }).then(onClose).catch(() => undefined);
                            }}
                            className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white hover:bg-blue-700 font-medium disabled:opacity-50">
                            {initial?.id ? "Enregistrer" : "Créer"}
                        </button>
                    )}
                </div>
            }
        >
            {periodeBloquee && (
                <div className="mx-6 mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2 text-xs text-amber-800">
                    <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                    La période a démarré — cette fiche est en lecture seule.
                </div>
            )}
            <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-sm font-medium">Code produit *</label>
                            <input className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                placeholder="PROD-X" value={form.produitCode ?? ""}
                                onChange={(e) => setForm({ ...form, produitCode: e.target.value })}
                                disabled={periodeBloquee} />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Libellé produit *</label>
                            <input className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.produitLibelle ?? ""}
                                onChange={(e) => setForm({ ...form, produitLibelle: e.target.value })}
                                disabled={periodeBloquee} />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-sm font-medium">Période de référence *</label>
                            <select className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.periodeRefId ?? ""}
                                onChange={(e) => setForm({ ...form, periodeRefId: e.target.value })}
                                disabled={periodeBloquee}>
                                {periodes.filter((p) => p.statut !== "CLOTURE").map((p) => (
                                    <option key={p.id} value={p.id}>{p.libelle}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-sm font-medium">Plan analytique (exercice) *</label>
                            <select className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                                value={form.planAnalytiqueId ?? ""}
                                onChange={(e) => setForm({ ...form, planAnalytiqueId: e.target.value })}
                                disabled={periodeBloquee}>
                                {plans.filter((p) => p.statut === "ACTIF").map((p) => (
                                    <option key={p.id} value={p.id}>{p.libelle}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>
        </FloatingModal>
    );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function CoutsStandardsPage() {
    const {
        fiches,
        loading: fichesLoading,
        error: fichesError,
        saveFiche: persistFiche,
        removeFiche,
    } = useCoutsStandardsApi();
    const {
        centres,
        loading: centresLoading,
        error: centresError,
    } = useCentresAnalyseApi();
    const {
        periodes,
        exercices,
        loading: periodesLoading,
        error: periodesError,
    } = usePeriodesAnalytiquesAlignees();
    const plans = plansFromExercices(exercices);
    const loading = centresLoading || periodesLoading || fichesLoading;
    const error = centresError ?? periodesError ?? fichesError;

    const [ficheModal, setFicheModal] = useState<{ open: boolean; initial?: Partial<FicheCoutStandard> }>({ open: false });
    const [ligneModal, setLigneModal] = useState<{ open: boolean; ficheId: string; initial?: Partial<LigneCoutStandard> } | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [deleteFicheId, setDeleteFicheId] = useState<string | null>(null);
    const [filterPeriode, setFilterPeriode] = useState<string>("all");

    useEffect(() => {
        if (fiches.length > 0 && !expanded) {
            setExpanded(fiches[0]?.id ?? null);
        }
    }, [fiches, expanded]);

    const periodesDisponibles = Array.from(new Set(fiches.map((f) => f.periodeRefId)));
    const filtered = fiches.filter((f) => filterPeriode === "all" || f.periodeRefId === filterPeriode);

    async function saveLigne(ficheId: string, ligne: LigneCoutStandard) {
        const fiche = fiches.find((f) => f.id === ficheId);
        if (!fiche) return;
        const exists = fiche.lignes.some((l) => l.id === ligne.id);
        await persistFiche({
            ...fiche,
            lignes: exists
                ? fiche.lignes.map((l) => (l.id === ligne.id ? ligne : l))
                : [...fiche.lignes, ligne],
        });
    }

    function deleteLigne(ficheId: string, ligneId: string) {
        const fiche = fiches.find((f) => f.id === ficheId);
        if (!fiche) return;
        persistFiche({ ...fiche, lignes: fiche.lignes.filter((l) => l.id !== ligneId) }).catch(() => undefined);
    }

    /** Copie la fiche vers la période ouverte suivante, ou la même s'il n'y en a pas d'autre. */
    function dupliquerFiche(fiche: FicheCoutStandard) {
        const origine = periodes.find((p) => p.id === fiche.periodeRefId);
        const suivante = periodes
            .filter((p) => p.statut !== "CLOTURE" && !!origine && p.dateDebut > origine.dateDebut)
            .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut))[0];
        persistFiche({
            ...fiche,
            id: `fcs-${Date.now()}`,
            produitCode: suivante ? fiche.produitCode : `${fiche.produitCode}-COPIE`,
            periodeRefId: suivante?.id ?? fiche.periodeRefId,
            periodeCommencee: false,
            lignes: fiche.lignes.map((l) => ({ ...l, id: `${l.id}-c` })),
        })
            .then((saved) => setExpanded(saved.id))
            .catch(() => undefined);
    }

    if (loading && periodes.length === 0 && centres.length === 0) {
        return <CustomPageLoader message="Chargement des coûts standards..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />
            {ficheModal.open && (
                <FicheModal
                    initial={ficheModal.initial}
                    periodes={periodes}
                    plans={plans}
                    onClose={() => setFicheModal({ open: false })}
                    onSave={persistFiche}
                />
            )}
            {ligneModal && (
                <LigneModal
                    initial={ligneModal.initial}
                    centres={centres}
                    onClose={() => setLigneModal(null)}
                    onSave={(l) => saveLigne(ligneModal.ficheId, l)}
                />
            )}
            {deleteFicheId && (
                <ConfirmDialog
                    title="Supprimer cette fiche ?"
                    onClose={() => setDeleteFicheId(null)}
                    onConfirm={() => {
                        removeFiche(deleteFicheId).then(() => setDeleteFicheId(null)).catch(() => undefined);
                    }}
                >
                    <p className="text-sm text-muted-foreground">
                        La fiche et ses composantes seront effacées. Les écarts de cette période ne pourront plus être calculés.
                    </p>
                </ConfirmDialog>
            )}

            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Coûts Standards (Préétablis)</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Normes de consommation et coûts de référence par produit (Paramétrage 9)
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setFicheModal({ open: true })}
                        className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 shadow-sm">
                        <Plus className="h-4 w-4" /> Nouvelle fiche
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                    { label: "Total fiches", val: fiches.length, color: "text-primary" },
                    { label: "Modifiables", val: fiches.filter((f) => !f.periodeCommencee).length, color: "text-emerald-700" },
                    { label: "Verrouillées", val: fiches.filter((f) => f.periodeCommencee).length, color: "text-amber-600" },
                    { label: "Lignes totales", val: fiches.reduce((s, f) => s + f.lignes.length, 0), color: "text-indigo-600" },
                ].map((s) => (
                    <div key={s.label} className="bg-card rounded-xl border border-border p-4 text-center shadow-sm">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.val}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
                    </div>
                ))}
            </div>

            {/* Filtre période */}
            <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-muted-foreground">Période :</span>
                <div className="flex border border-border rounded-xl overflow-hidden">
                    <button onClick={() => setFilterPeriode("all")}
                        className={`px-3 py-2 text-sm transition-colors ${filterPeriode === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
                        Toutes
                    </button>
                    {periodesDisponibles.map((pid) => {
                        const p = periodes.find((x) => x.id === pid);
                        return (
                            <button key={pid} onClick={() => setFilterPeriode(pid)}
                                className={`px-3 py-2 text-sm transition-colors ${filterPeriode === pid ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
                                {p?.libelle ?? "Période supprimée"}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Fiches */}
            <div className="space-y-4">
                {filtered.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                        Aucune fiche de coût standard. Créez-en une par produit pour comparer le prévu et le réel.
                    </div>
                )}
                {filtered.map((fiche) => {
                    const isOpen = expanded === fiche.id;
                    const periode = periodes.find((p) => p.id === fiche.periodeRefId);
                    const totalCoutStandard = fiche.lignes.reduce((s, l) => s + l.coutStandardTotal, 0);

                    return (
                        <div key={fiche.id} className={`bg-card rounded-2xl border shadow-sm overflow-hidden transition-all ${fiche.periodeCommencee ? "border-amber-200" : "border-border"}`}>
                            {/* En-tête fiche */}
                            <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-secondary/20 transition-colors"
                                onClick={() => setExpanded(isOpen ? null : fiche.id)}>
                                <div className="flex items-center gap-3 min-w-0">
                                    {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-foreground">{fiche.produitLibelle}</span>
                                            <span className="font-mono text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{fiche.produitCode}</span>
                                            {fiche.periodeCommencee
                                                ? <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[10px] font-bold"><Lock className="h-2.5 w-2.5" />Verrouillée</span>
                                                : <span className="flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold"><CheckCircle2 className="h-2.5 w-2.5" />Modifiable</span>}
                                        </div>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            Période : {periode?.libelle ?? "période supprimée"} · {fiche.lignes.length} composante(s) · Total : {formatCurrency(totalCoutStandard)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <button onClick={() => dupliquerFiche(fiche)}
                                        className="flex items-center gap-1 px-2.5 py-1.5 border border-border rounded-xl text-xs font-medium hover:bg-secondary">
                                        <Copy className="h-3.5 w-3.5" /> Dupliquer
                                    </button>
                                    {!fiche.periodeCommencee && (
                                        <button onClick={() => setFicheModal({ open: true, initial: fiche })}
                                            className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10">
                                            <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                    <button onClick={() => setDeleteFicheId(fiche.id)}
                                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>

                            {/* Lignes de coût */}
                            {isOpen && (
                                <div className="border-t border-border">
                                    {/* Tableau des lignes */}
                                    {fiche.lignes.length > 0 && (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-sm">
                                                <thead className="bg-muted/50 border-b border-border">
                                                    <tr>
                                                        {["Composante", "Centre", "Libellé", "Qté std", "Coût unit. std", "Coût std total", "Act. normale", ""].map((h) => (
                                                            <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase whitespace-nowrap">{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {fiche.lignes.map((l) => {
                                                        const cfg = COMPOSANTE_CONFIG[l.composante];
                                                        return (
                                                            <tr key={l.id} className="border-b border-border/50 hover:bg-secondary/20">
                                                                <td className="px-4 py-2.5">
                                                                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${cfg.color}`}>{cfg.label}</span>
                                                                </td>
                                                                <td className="px-4 py-2.5 text-xs text-muted-foreground">{l.centreLibelle ?? "—"}</td>
                                                                <td className="px-4 py-2.5 font-medium max-w-[200px] truncate" title={l.libelle}>{l.libelle}</td>
                                                                <td className="px-4 py-2.5 text-right font-mono text-xs">{l.quantiteStandard}</td>
                                                                <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(l.coutUnitaireStandard)}</td>
                                                                <td className="px-4 py-2.5 text-right font-mono font-bold text-indigo-700">{formatCurrency(l.coutStandardTotal)}</td>
                                                                <td className="px-4 py-2.5 text-right text-xs text-muted-foreground">{l.activiteNormale ?? "—"}</td>
                                                                <td className="px-4 py-2.5">
                                                                    {!fiche.periodeCommencee && (
                                                                        <div className="flex items-center gap-1">
                                                                            <button onClick={() => setLigneModal({ open: true, ficheId: fiche.id, initial: l })}
                                                                                className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary">
                                                                                <Pencil className="h-3 w-3" />
                                                                            </button>
                                                                            <button onClick={() => deleteLigne(fiche.id, l.id)}
                                                                                className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                                                                                <Trash2 className="h-3 w-3" />
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                                <tfoot className="bg-muted/30 border-t border-border">
                                                    <tr>
                                                        <td colSpan={5} className="px-4 py-2.5 font-bold text-sm">Coût standard total de la fiche</td>
                                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-lg text-primary">{formatCurrency(totalCoutStandard)}</td>
                                                        <td colSpan={2} />
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>
                                    )}

                                    {/* Ajouter une ligne */}
                                    {!fiche.periodeCommencee && (
                                        <div className="p-4 flex items-center justify-between bg-muted/10 border-t border-border">
                                            {fiche.lignes.length === 0 && (
                                                <p className="text-sm text-muted-foreground italic">Aucune composante. Ajoutez des éléments de coût.</p>
                                            )}
                                            <button onClick={() => setLigneModal({ open: true, ficheId: fiche.id })}
                                                className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-medium hover:bg-primary/90 ml-auto">
                                                <Plus className="h-3.5 w-3.5" /> Ajouter une composante
                                            </button>
                                        </div>
                                    )}
                                    {fiche.periodeCommencee && fiche.lignes.length === 0 && (
                                        <div className="p-4 text-center text-sm text-muted-foreground">Aucune composante définie.</div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="bg-muted/20 border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground text-sm mb-1">Règles métier</p>
                <p><strong>Verrouillage :</strong> une fiche verrouillée ne peut plus être ni modifiée ni supprimée.</p>
                <p><strong>Duplication :</strong> reprend la fiche pour la prochaine période ouverte.</p>
                <p><strong>Écarts :</strong> le coût standard est comparé au coût réel dans « Coûts préétablis ».</p>
            </div>
        </div>
    );
}

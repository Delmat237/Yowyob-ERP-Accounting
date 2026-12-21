"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import {
    AlertCircle, Plus, Pencil, Trash2, KeyRound,
} from "lucide-react";
import { useClesRepartitionApi } from "@/hooks/use-cles-repartition-api";
import { useCentresAnalyseApi } from "@/hooks/use-centres-analyse-api";
import { useChargesVentilees } from "@/hooks/use-charges-ventilees";
import { useComptesAnalytiquesApi } from "@/hooks/use-comptes-analytiques-api";
import { useComptesComptablesCG } from "@/hooks/use-comptes-comptables-cg";
import { useEcrituresAnalytiquesApi } from "@/hooks/use-ecritures-analytiques-api";
import { usePeriodeSelectionnee } from "@/hooks/use-periode-selectionnee";
import { usePeriodesAnalytiquesAlignees } from "@/hooks/use-periodes-analytiques-alignees";
import {
    clesVersPrincipaux,
    estAuxiliaire,
    repartitionPrimaire,
    repartitionSecondaire,
    totauxParCentre,
} from "@/lib/analytique/repartition-calculs";
import { DataNotice } from "@/components/analytique/data-notice";
import {
    TYPE_CLE_LABELS,
    type CleRepartitionUi,
    type TypeCleRepartition,
} from "@/lib/analytique/cle-repartition";
import { FloatingModal } from "@/components/ui/floating-modal";
import { ConfirmDialog } from "@/components/analytique/confirm-dialog";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";

function CleRepartitionModal({
    initial,
    centreOptions,
    onClose,
    onSave,
}: {
    initial?: Partial<CleRepartitionUi>;
    centreOptions: { id: string; libelle: string }[];
    onClose: () => void;
    onSave: (data: CleRepartitionUi) => Promise<unknown>;
}) {
    const [form, setForm] = useState<Partial<CleRepartitionUi>>({
        code: "",
        libelle: "",
        type: "FIXE",
        actif: true,
        lignes: [],
        ...initial,
    });
    const [saving, setSaving] = useState(false);

    const totalPct = (form.lignes ?? []).reduce((s, l) => s + l.pourcentage, 0);
    const isValid =
        (form.code?.trim() ?? "") !== "" &&
        (form.libelle?.trim() ?? "") !== "" &&
        (form.type !== "FIXE" || (form.lignes ?? []).length === 0 || Math.abs(totalPct - 100) < 0.01);

    const addLigne = () => {
        setForm((f) => ({
            ...f,
            lignes: [
                ...(f.lignes ?? []),
                { centreId: centreOptions[0]?.id ?? "", pourcentage: 0 },
            ],
        }));
    };

    return (
        <FloatingModal
            title={initial?.id ? "Modifier la clé" : "Nouvelle clé de répartition"}
            onClose={onClose}
            footer={
                <div className="flex justify-end gap-3 px-6 py-4">
                    <button onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-slate-300 hover:bg-slate-50">
                        Annuler
                    </button>
                    <button
                        disabled={!isValid || saving}
                        onClick={async () => {
                            setSaving(true);
                            try {
                                await onSave({
                                    id: form.id ?? `cle-${Date.now()}`,
                                    code: form.code!.trim(),
                                    libelle: form.libelle!.trim(),
                                    type: form.type as TypeCleRepartition,
                                    actif: form.actif ?? true,
                                    lignes: form.lignes ?? [],
                                });
                                onClose();
                            } catch {
                                // L'erreur du serveur est déjà affichée ; la saisie reste à l'écran.
                            } finally {
                                setSaving(false);
                            }
                        }}
                        className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white hover:bg-blue-700 font-medium disabled:opacity-50"
                    >
                        Enregistrer
                    </button>
                </div>
            }
        >
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-sm font-medium">Code *</label>
                        <input
                            className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                            value={form.code ?? ""}
                            onChange={(e) => setForm({ ...form, code: e.target.value })}
                        />
                    </div>
                    <div>
                        <label className="text-sm font-medium">Type *</label>
                        <select
                            className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                            value={form.type ?? "FIXE"}
                            onChange={(e) => setForm({ ...form, type: e.target.value as TypeCleRepartition })}
                        >
                            {(Object.keys(TYPE_CLE_LABELS) as TypeCleRepartition[]).map((t) => (
                                <option key={t} value={t}>{TYPE_CLE_LABELS[t]}</option>
                            ))}
                        </select>
                    </div>
                </div>
                <div>
                    <label className="text-sm font-medium">Libellé *</label>
                    <input
                        className="mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input"
                        value={form.libelle ?? ""}
                        onChange={(e) => setForm({ ...form, libelle: e.target.value })}
                    />
                </div>
                {form.type === "FIXE" && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-bold">Lignes de répartition</p>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${Math.abs(totalPct - 100) < 0.01 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                                {totalPct.toFixed(1)}%
                            </span>
                            <button type="button" onClick={addLigne} className="text-xs px-2 py-1 border rounded-lg hover:bg-secondary">
                                <Plus className="h-3 w-3 inline" /> Ligne
                            </button>
                        </div>
                        {(form.lignes ?? []).map((l, idx) => (
                            <div key={idx} className="grid grid-cols-[1fr_80px_auto] gap-2 items-center">
                                <select
                                    className="text-sm border border-border rounded-lg px-2 py-1.5 bg-input"
                                    value={l.centreId}
                                    onChange={(e) => {
                                        const lignes = [...(form.lignes ?? [])];
                                        lignes[idx] = { ...lignes[idx], centreId: e.target.value };
                                        setForm({ ...form, lignes });
                                    }}
                                >
                                    {centreOptions.map((c) => (
                                        <option key={c.id} value={c.id}>{c.libelle}</option>
                                    ))}
                                </select>
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    className="text-sm border border-border rounded-lg px-2 py-1.5 bg-input text-center"
                                    value={l.pourcentage}
                                    onChange={(e) => {
                                        const lignes = [...(form.lignes ?? [])];
                                        lignes[idx] = { ...lignes[idx], pourcentage: parseFloat(e.target.value) || 0 };
                                        setForm({ ...form, lignes });
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setForm({ ...form, lignes: (form.lignes ?? []).filter((_, i) => i !== idx) })}
                                    className="p-1 text-muted-foreground hover:text-destructive"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </FloatingModal>
    );
}

export default function RepartitionPage() {
    const { cles, loading, error: clesError, saveCle, deleteCle } = useClesRepartitionApi();
    const { centres, error: centresError } = useCentresAnalyseApi();
    const { charges, error: chargesError } = useChargesVentilees();
    const { ecritures, error: ecrituresError } = useEcrituresAnalytiquesApi();
    const { comptes } = useComptesAnalytiquesApi();
    const { accounts: comptesCG } = useComptesComptablesCG({ classes: [6] });
    const { periodes, error: periodesError } = usePeriodesAnalytiquesAlignees();
    const { periodeId, setPeriodeId } = usePeriodeSelectionnee(periodes);
    const error = clesError ?? centresError ?? chargesError ?? ecrituresError ?? periodesError;

    const centreOptions = centres.filter((c) => c.actif).map((c) => ({ id: c.id, libelle: c.libelle }));
    const [step, setStep] = useState<"cles" | "primaire" | "secondaire">("cles");
    const [cleModal, setCleModal] = useState<{ open: boolean; initial?: Partial<CleRepartitionUi> }>({ open: false });
    const [deleteCleId, setDeleteCleId] = useState<string | null>(null);
    /** Clé choisie pour chaque centre auxiliaire : sert au calcul affiché, rien n'est comptabilisé. */
    const [cleParAuxiliaire, setCleParAuxiliaire] = useState<Record<string, string>>({});

    const lignesPrimaires = useMemo(
        () =>
            repartitionPrimaire(
                charges,
                ecritures,
                periodeId,
                (no) => {
                    const compte = comptesCG.find((c) => c.noCompte === no);
                    return compte ? `${no} ${compte.libelle}` : no;
                },
                (id) => {
                    const compte = comptes.find((c) => c.id === id);
                    return compte ? `${compte.numero} ${compte.libelle}` : "Nature non reliée";
                },
            ),
        [charges, ecritures, periodeId, comptesCG, comptes],
    );
    const totauxPrimaires = totauxParCentre(lignesPrimaires);
    const totalGeneral = lignesPrimaires.reduce((s, l) => s + l.total, 0);
    const colonnes = centres
        .filter((c) => c.actif || totauxPrimaires[c.id])
        .sort((x, y) => Number(estAuxiliaire(x)) - Number(estAuxiliaire(y)));
    const principaux = colonnes.filter((c) => !estAuxiliaire(c));

    const clesUtilisables = clesVersPrincipaux(cles, centres);
    const transferts = repartitionSecondaire(totauxPrimaires, centres, clesUtilisables, cleParAuxiliaire);
    const recus = totauxParCentre(transferts);
    const auxiliairesSansCle = transferts.filter((t) => !t.cleId).length;

    const getCentreLabel = (id: string) => centres.find((c) => c.id === id)?.libelle ?? "centre supprimé";

    if (loading && cles.length === 0) {
        return <CustomPageLoader message="Chargement des clés de répartition..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />

            {cleModal.open && (
                <CleRepartitionModal
                    initial={cleModal.initial}
                    centreOptions={centreOptions}
                    onClose={() => setCleModal({ open: false })}
                    onSave={saveCle}
                />
            )}
            {deleteCleId && (
                <ConfirmDialog
                    title="Supprimer cette clé ?"
                    onClose={() => setDeleteCleId(null)}
                    onConfirm={() => {
                        deleteCle(deleteCleId).then(() => setDeleteCleId(null)).catch(() => undefined);
                    }}
                >
                    <p className="text-sm text-muted-foreground">Cette action est irréversible.</p>
                </ConfirmDialog>
            )}

            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Tableau de Répartition</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Comment les charges de la période se partagent entre vos centres d&apos;analyse
                    </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    Période
                    <select
                        className="rounded-xl border border-border bg-input px-3 py-2 text-sm text-foreground"
                        value={periodeId}
                        onChange={(e) => setPeriodeId(e.target.value)}
                    >
                        {periodes.map((p) => (
                            <option key={p.id} value={p.id}>{p.libelle}</option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="flex gap-3 flex-wrap">
                {([
                    { key: "cles", label: "Clés de répartition" },
                    { key: "primaire", label: "① Répartition primaire" },
                    { key: "secondaire", label: "② Répartition secondaire" },
                ] as const).map((s) => (
                    <button
                        key={s.key}
                        onClick={() => setStep(s.key)}
                        className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${step === s.key
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "border-border text-muted-foreground hover:bg-secondary"
                            }`}
                    >
                        {s.label}
                    </button>
                ))}
            </div>

            {step === "cles" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-muted-foreground">
                            {cles.length} clé(s) de répartition
                        </p>
                        <button
                            onClick={() => setCleModal({ open: true })}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium"
                        >
                            <Plus className="h-4 w-4" /> Nouvelle clé
                        </button>
                    </div>
                    {cles.length === 0 ? (
                        <div className="text-center py-12 border border-dashed border-border rounded-2xl text-muted-foreground text-sm">
                            Aucune clé de répartition. Créez-en une pour ventiler les charges indirectes.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {cles.map((cle) => {
                                const totalPct = cle.lignes.reduce((s, l) => s + l.pourcentage, 0);
                                const ok = cle.type !== "FIXE" || cle.lignes.length === 0 || Math.abs(totalPct - 100) < 0.01;
                                return (
                                    <div key={cle.id} className={`bg-card rounded-2xl border shadow-sm p-4 ${ok ? "border-border" : "border-amber-300"}`}>
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex items-start gap-3">
                                                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600">
                                                    <KeyRound className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded">{cle.code}</span>
                                                        <p className="font-semibold">{cle.libelle}</p>
                                                        <span className="text-[10px] text-muted-foreground">{TYPE_CLE_LABELS[cle.type]}</span>
                                                    </div>
                                                    {cle.type === "FIXE" && cle.lignes.length > 0 && (
                                                        <div className="mt-2 flex flex-wrap gap-2">
                                                            {cle.lignes.map((l, i) => (
                                                                <span key={i} className="text-xs bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1">
                                                                    {getCentreLabel(l.centreId)} : {l.pourcentage}%
                                                                </span>
                                                            ))}
                                                            <span className={`text-xs font-bold ${ok ? "text-emerald-600" : "text-rose-600"}`}>
                                                                Σ {totalPct.toFixed(1)}%
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex gap-1">
                                                <button onClick={() => setCleModal({ open: true, initial: cle })} className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary">
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button onClick={() => setDeleteCleId(cle.id)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {step === "primaire" && (
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Chaque ligne vient des charges ventilées et des écritures analytiques validées de la période.
                        Pour changer un montant, modifiez la charge dans{" "}
                        <Link href="/analytique/ventilation" className="text-primary underline">Ventilation</Link>.
                    </p>
                    {lignesPrimaires.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                            Aucune charge ventilée ni écriture analytique validée pour cette période.{" "}
                            <Link href="/analytique/ventilation" className="text-primary underline">Ventiler une charge</Link>
                        </div>
                    ) : (
                        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/50 border-b border-border">
                                    <tr className="text-xs font-semibold text-muted-foreground uppercase">
                                        <th className="text-left px-4 py-3">Nature de charge</th>
                                        <th className="text-right px-4 py-3">Total</th>
                                        {colonnes.map((c) => (
                                            <th key={c.id} className={`text-right px-3 py-3 ${estAuxiliaire(c) ? "text-cyan-600" : "text-indigo-600"}`}>
                                                {c.libelle}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {lignesPrimaires.map((l) => (
                                        <tr key={l.cle} className="border-b border-border/50 hover:bg-secondary/20">
                                            <td className="px-4 py-2.5 font-medium">{l.libelle}</td>
                                            <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(l.total)}</td>
                                            {colonnes.map((c) => (
                                                <td key={c.id} className="px-3 py-2.5 text-right font-mono text-xs text-muted-foreground">
                                                    {l.parCentre[c.id] ? formatCurrency(l.parCentre[c.id]) : "—"}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="bg-muted/30 border-t border-border font-bold">
                                    <tr>
                                        <td className="px-4 py-3">Total par centre</td>
                                        <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(totalGeneral)}</td>
                                        {colonnes.map((c) => (
                                            <td key={c.id} className="px-3 py-3 text-right font-mono text-xs">
                                                {formatCurrency(totauxPrimaires[c.id] ?? 0)}
                                            </td>
                                        ))}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {step === "secondaire" && (
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Le coût des centres auxiliaires est reversé aux centres principaux selon la clé choisie. C&apos;est un
                        calcul affiché à l&apos;écran : il ne crée aucune écriture.
                    </p>
                    {lignesPrimaires.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                            Aucune charge ventilée ni écriture analytique validée pour cette période.{" "}
                            <Link href="/analytique/ventilation" className="text-primary underline">Ventiler une charge</Link>
                        </div>
                    ) : (
                        <>
                            {transferts.length > 0 && clesUtilisables.length === 0 && (
                                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    Il faut une clé de type « {TYPE_CLE_LABELS.FIXE} » qui totalise 100 % et ne vise que des centres
                                    principaux. Créez-la dans l&apos;onglet « Clés de répartition ».
                                </div>
                            )}
                            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-muted/50 border-b border-border">
                                        <tr className="text-xs font-semibold text-muted-foreground uppercase">
                                            <th className="text-left px-4 py-3">Centre auxiliaire</th>
                                            <th className="text-right px-4 py-3">À reverser</th>
                                            <th className="text-left px-4 py-3">Clé</th>
                                            {principaux.map((c) => (
                                                <th key={c.id} className="text-right px-3 py-3 text-indigo-600">{c.libelle}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {transferts.length === 0 && (
                                            <tr>
                                                <td colSpan={3 + principaux.length} className="px-4 py-6 text-center text-muted-foreground">
                                                    Aucun centre auxiliaire n&apos;a reçu de charge sur cette période.
                                                </td>
                                            </tr>
                                        )}
                                        {transferts.map((t) => (
                                            <tr key={t.centreId} className="border-b border-border/50">
                                                <td className="px-4 py-2.5 font-medium text-cyan-700">{getCentreLabel(t.centreId)}</td>
                                                <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(t.montant)}</td>
                                                <td className="px-4 py-2.5">
                                                    <select
                                                        aria-label={`Clé pour ${getCentreLabel(t.centreId)}`}
                                                        className="rounded-lg border border-border bg-input px-2 py-1 text-sm"
                                                        value={t.cleId ?? ""}
                                                        onChange={(e) =>
                                                            setCleParAuxiliaire((prev) => ({ ...prev, [t.centreId]: e.target.value }))
                                                        }
                                                    >
                                                        <option value="">Choisir…</option>
                                                        {clesUtilisables.map((c) => (
                                                            <option key={c.id} value={c.id}>{c.libelle}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                {principaux.map((c) => (
                                                    <td key={c.id} className="px-3 py-2.5 text-right font-mono text-xs text-muted-foreground">
                                                        {t.parCentre[c.id] ? formatCurrency(t.parCentre[c.id]) : "—"}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="bg-indigo-50/50 border-t border-indigo-200 font-bold text-indigo-800">
                                        <tr>
                                            <td colSpan={3} className="px-4 py-3">
                                                Total par centre principal
                                                {auxiliairesSansCle > 0 && (
                                                    <span className="ml-2 text-xs font-medium text-amber-700">
                                                        incomplet : {auxiliairesSansCle} centre(s) auxiliaire(s) sans clé
                                                    </span>
                                                )}
                                            </td>
                                            {principaux.map((c) => (
                                                <td key={c.id} className="px-3 py-3 text-right font-mono text-xs">
                                                    {formatCurrency((totauxPrimaires[c.id] ?? 0) + (recus[c.id] ?? 0))}
                                                </td>
                                            ))}
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

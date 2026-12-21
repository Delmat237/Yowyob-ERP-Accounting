"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
    ReferenceLine,
} from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { Activity } from "lucide-react";
import { useCoutsAnalytiquesApi } from "@/hooks/use-couts-analytiques-api";
import { computeTotauxDirectCosting, moins } from "@/lib/analytique/couts-calculs";
import type { CoutProduit } from "@/lib/analytique/types";
import { DataNotice } from "@/components/analytique/data-notice";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";

type ChampEditable = "chiffreAffaires" | "chargesVariables" | "chargesFixesSpecifiques";

const NON_RENSEIGNE = "non renseigné";
const montant = (v?: number) => (v === undefined ? NON_RENSEIGNE : formatCurrency(v));
const pourcent = (v?: number) => (v === undefined ? "—" : `${(v * 100).toFixed(1)}%`);
/** Vert, rouge, ou neutre tant que le montant n'est pas connu. */
const ton = (v: number | undefined, positif: string, negatif: string, neutre: string) =>
    v === undefined ? neutre : v >= 0 ? positif : negatif;

const TABS = ["Direct Costing", "Marge sur Coût Spécifique", "Seuil de Rentabilité"] as const;
type TabType = typeof TABS[number];

function EditableCell({ value, onSave }: { value?: number; onSave: (v: number) => void }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState("");

    function commit() {
        setEditing(false);
        const saisi = Number(draft);
        if (draft.trim() !== "" && Number.isFinite(saisi) && saisi >= 0 && saisi !== value) onSave(saisi);
    }

    if (editing) {
        return (
            <input
                autoFocus
                type="number"
                className="w-28 border border-primary rounded-lg px-2 py-1 bg-input text-sm text-right font-mono"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
            />
        );
    }

    return (
        <button
            type="button"
            title="Cliquez pour modifier"
            onClick={() => { setDraft(value === undefined ? "" : String(value)); setEditing(true); }}
            className={`cursor-pointer hover:underline underline-offset-2 hover:text-primary ${value === undefined ? "text-muted-foreground italic" : "font-mono"}`}
        >
            {value === undefined ? "à saisir" : formatCurrency(value)}
        </button>
    );
}

export default function CoutsPartielsPage() {
    const {
        periodes,
        periodeId,
        setPeriodeId,
        produits,
        saveProduit,
        produitsDirectCosting: data,
        loading,
        error,
    } = useCoutsAnalytiquesApi();

    const [tab, setTab] = useState<TabType>("Direct Costing");

    // ─── Totaux : `undefined` dès qu'il manque une valeur ─────────────────────
    const totaux = computeTotauxDirectCosting(data);
    const chargesFixes = moins(totaux.MCV, totaux.resultat);
    const tauxMcvGlobal = totaux.MCV !== undefined && totaux.CA ? totaux.MCV / totaux.CA : undefined;
    const seuilCA =
        chargesFixes !== undefined && tauxMcvGlobal !== undefined && tauxMcvGlobal > 0
            ? chargesFixes / tauxMcvGlobal
            : undefined;

    const updateField = (id: string, field: ChampEditable, val: number) => {
        const produit = produits.find((p) => p.id === id);
        if (!produit) return;
        const maj: CoutProduit = { ...produit, [field]: val };
        saveProduit(maj).catch(() => undefined);
    };

    // La simulation part de champs vides : aucun prix n'est proposé à la place de l'utilisateur.
    const [simPrixSaisi, setSimPrix] = useState<number | undefined>();
    const [simCVSaisi, setSimCV] = useState<number | undefined>();
    const [simCFSaisi, setSimCF] = useState<number | undefined>();
    const simPrix = simPrixSaisi ?? 0;
    const simCV = simCVSaisi ?? 0;
    const simCF = simCFSaisi ?? chargesFixes ?? 0;

    // Simulation seuil
    const seuilRentabilite = simPrix - simCV > 0 ? simCF / (simPrix - simCV) : 0;
    const simChart = useMemo(() => {
        if (!isFinite(seuilRentabilite) || seuilRentabilite <= 0) return [];
        return Array.from({ length: 7 }).map((_, i) => {
            const q = Math.max(0, seuilRentabilite * (0.2 + i * 0.3));
            return { q: Math.round(q), CA: q * simPrix, CTotal: simCF + q * simCV };
        });
    }, [seuilRentabilite, simPrix, simCV, simCF]);

    if (loading && data.length === 0) {
        return <CustomPageLoader message="Chargement des coûts partiels..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Coûts Partiels</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">Direct costing, coût spécifique et seuil de rentabilité (Axe 2)</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {periodes.length > 0 && (
                        <select
                            className="text-sm border border-border rounded-xl px-3 py-2 bg-card"
                            value={periodeId}
                            onChange={(e) => setPeriodeId(e.target.value)}
                        >
                            {periodes.map((p) => (
                                <option key={p.id} value={p.id}>{p.libelle}</option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {data.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                    Aucun produit pour cette période. Ajoutez vos produits et leurs coûts dans{" "}
                    <Link href="/analytique/couts-complets" className="text-primary underline">Coûts complets</Link>.
                </div>
            )}

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: "Chiffre d'affaires total", val: totaux.CA, color: "text-emerald-700" },
                    { label: "Charges Variables", val: totaux.CV, color: "text-cyan-700" },
                    { label: "Marge sur coûts variables globale", val: totaux.MCV, color: "text-indigo-700" },
                    { label: "Résultat Analytique", val: totaux.resultat, color: ton(totaux.resultat, "text-emerald-700", "text-rose-600", "text-muted-foreground") },
                ].map((k) => (
                    <div key={k.label} className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                        <p className="text-xs text-muted-foreground font-medium">{k.label}</p>
                        <p className={`font-bold mt-1 ${k.val === undefined ? "text-sm text-muted-foreground" : `text-xl ${k.color}`}`}>{montant(k.val)}</p>
                    </div>
                ))}
            </div>

            {/* Onglets */}
            <div className="flex border-b border-border gap-1">
                {TABS.map((t) => (
                    <button key={t} onClick={() => setTab(t)}
                        className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                        {t}
                    </button>
                ))}
            </div>

            {/* ── Direct Costing ── */}
            {tab === "Direct Costing" && (
                <div className="space-y-4">
                    <p className="text-xs text-muted-foreground italic">Cliquez sur un chiffre d&apos;affaires ou des charges variables pour les saisir. La valeur est enregistrée aussitôt.</p>
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
                        <div className="p-4 border-b border-border bg-muted/20">
                            <h3 className="text-sm font-bold">Compte de Résultat Différentiel (Direct Costing Simple)</h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-muted/50 border-b border-border">
                                        <th className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase text-xs">Élément</th>
                                        {data.map((p) => <th key={p.id} className="px-4 py-3 text-right font-semibold text-muted-foreground uppercase text-xs">{p.produit}</th>)}
                                        <th className="px-4 py-3 text-right font-semibold uppercase text-xs bg-muted text-primary">Global</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b border-border/50">
                                        <td className="px-4 py-3 font-medium">Chiffre d&apos;affaires</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right"><EditableCell value={p.CA} onSave={(v) => updateField(p.id, "chiffreAffaires", v)} /></td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-muted/30 font-bold">{montant(totaux.CA)}</td>
                                    </tr>
                                    <tr className="border-b border-border/50 text-cyan-700">
                                        <td className="px-4 py-3">Charges variables</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right"><EditableCell value={p.CV} onSave={(v) => updateField(p.id, "chargesVariables", v)} /></td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-cyan-50/50">{montant(totaux.CV)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border font-bold">
                                        <td className="px-4 py-3 text-indigo-700">Marge sur coûts variables</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right font-mono text-indigo-700">{montant(moins(p.CA, p.CV))}</td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-indigo-50 text-indigo-700">{montant(totaux.MCV)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border text-rose-700">
                                        <td className="px-4 py-3 font-bold">Charges fixes globales</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right font-mono text-muted-foreground/30">—</td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-rose-50 font-bold">{montant(chargesFixes)}</td>
                                    </tr>
                                    <tr className={ton(totaux.resultat, "bg-emerald-50", "bg-rose-50", "bg-muted/30")}>
                                        <td className={`px-4 py-4 font-bold ${ton(totaux.resultat, "text-emerald-800", "text-rose-800", "text-foreground")}`}>Résultat Analytique</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-4 text-right font-mono text-muted-foreground/30">—</td>)}
                                        <td className={`px-4 py-4 text-right font-mono font-bold text-lg ${ton(totaux.resultat, "text-emerald-700", "text-rose-600", "text-muted-foreground")}`}>{montant(totaux.resultat)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Taux MCV par produit */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {data.map((p) => {
                            const mcv = moins(p.CA, p.CV);
                            const taux = mcv !== undefined && p.CA ? mcv / p.CA : undefined;
                            return (
                                <div key={p.id} className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                                    <p className="text-xs font-semibold text-muted-foreground uppercase">{p.produit}</p>
                                    <div className="flex items-end justify-between mt-2">
                                        <div><p className="text-xs text-muted-foreground">Marge sur coûts variables</p><p className="text-lg font-bold text-indigo-700">{montant(mcv)}</p></div>
                                        <div className="text-right"><p className="text-xs text-muted-foreground">Taux de marge sur coûts variables</p><p className="text-lg font-bold text-primary">{pourcent(taux)}</p></div>
                                    </div>
                                    <div className="mt-2 h-2 w-full bg-secondary rounded-full overflow-hidden">
                                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, Math.max(0, (taux ?? 0) * 100))}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── Marge sur Coût Spécifique ── */}
            {tab === "Marge sur Coût Spécifique" && (
                <div className="space-y-4">
                    <p className="text-xs text-muted-foreground italic">Cliquez sur un montant pour le saisir. La valeur est enregistrée aussitôt.</p>
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
                        <div className="p-4 border-b border-border bg-muted/20">
                            <h3 className="text-sm font-bold">Direct Costing Évolué (Coûts Spécifiques)</h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-muted/50 border-b border-border">
                                        <th className="px-4 py-3 text-left font-semibold text-muted-foreground uppercase text-xs">Élément</th>
                                        {data.map((p) => <th key={p.id} className="px-4 py-3 text-right font-semibold text-muted-foreground uppercase text-xs">{p.produit}</th>)}
                                        <th className="px-4 py-3 text-right font-semibold uppercase text-xs bg-muted text-primary">Global</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b border-border/50">
                                        <td className="px-4 py-3 font-medium">Chiffre d&apos;affaires</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right"><EditableCell value={p.CA} onSave={(v) => updateField(p.id, "chiffreAffaires", v)} /></td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-muted/30 font-bold">{montant(totaux.CA)}</td>
                                    </tr>
                                    <tr className="border-b border-border/50 text-cyan-700">
                                        <td className="px-4 py-3">Charges variables</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right"><EditableCell value={p.CV} onSave={(v) => updateField(p.id, "chargesVariables", v)} /></td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-cyan-50/50">{montant(totaux.CV)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border font-bold">
                                        <td className="px-4 py-3 text-indigo-700">Marge sur coûts variables</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right font-mono text-indigo-700">{montant(moins(p.CA, p.CV))}</td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-indigo-50 text-indigo-700">{montant(totaux.MCV)}</td>
                                    </tr>
                                    <tr className="border-b border-border/50 text-amber-700">
                                        <td className="px-4 py-3">Charges Fixes Spécifiques</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right"><EditableCell value={p.CFspec} onSave={(v) => updateField(p.id, "chargesFixesSpecifiques", v)} /></td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-amber-50/50">{montant(totaux.CFspec)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border font-bold">
                                        <td className="px-4 py-3 text-violet-700">Marge sur Coûts Spécifiques</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right font-mono text-violet-700">{montant(moins(p.CA, p.CV, p.CFspec))}</td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-violet-50 text-violet-700">{montant(moins(totaux.MCV, totaux.CFspec))}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border text-rose-700">
                                        <td className="px-4 py-3 font-bold">Charges Fixes Communes</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-3 text-right font-mono text-muted-foreground/30">—</td>)}
                                        <td className="px-4 py-3 text-right font-mono bg-rose-50 font-bold">{montant(totaux.CFcommunes)}</td>
                                    </tr>
                                    <tr className={ton(totaux.resultat, "bg-emerald-50", "bg-rose-50", "bg-muted/30")}>
                                        <td className={`px-4 py-4 font-bold ${ton(totaux.resultat, "text-emerald-800", "text-rose-800", "text-foreground")}`}>Résultat Global</td>
                                        {data.map((p) => <td key={p.id} className="px-4 py-4 text-right font-mono text-muted-foreground/30">—</td>)}
                                        <td className={`px-4 py-4 text-right font-mono font-bold text-lg ${ton(totaux.resultat, "text-emerald-700", "text-rose-600", "text-muted-foreground")}`}>{montant(totaux.resultat)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Indicateurs rentabilité par produit */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {data.map((p) => {
                            const mcs = moins(p.CA, p.CV, p.CFspec);
                            const texte = ton(mcs, "text-emerald-700", "text-rose-600", "text-muted-foreground");
                            return (
                                <div key={p.id} className={`rounded-2xl border p-4 shadow-sm ${ton(mcs, "bg-emerald-50 border-emerald-200", "bg-rose-50 border-rose-200", "bg-card border-border")}`}>
                                    <p className={`text-xs font-semibold uppercase ${texte}`}>{p.produit}</p>
                                    <p className={`text-xl font-bold mt-1 ${texte}`}>{montant(mcs)}</p>
                                    <p className={`text-xs mt-0.5 ${texte}`}>
                                        Marge sur coût spécifique — {ton(mcs, "couvre ses propres charges", "ne couvre pas ses propres charges", "à compléter")}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── Seuil de Rentabilité ── */}
            {tab === "Seuil de Rentabilité" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="space-y-4">
                        <div className="bg-card rounded-2xl border border-border p-5 shadow-sm space-y-4">
                            <h3 className="text-sm font-bold">Paramètres de simulation</h3>
                            {[
                                { label: "Prix de vente unitaire", val: simPrixSaisi, set: setSimPrix },
                                { label: "Coût variable unitaire", val: simCVSaisi, set: setSimCV },
                                { label: "Charges fixes totales", val: simCFSaisi ?? chargesFixes, set: setSimCF },
                            ].map(({ label, val, set }) => (
                                <div key={label}>
                                    <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1 block">{label}</label>
                                    <input type="number" className="w-full bg-input border border-border rounded-xl px-3 py-2 text-sm"
                                        min={0} value={val ?? ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
                                </div>
                            ))}
                        </div>

                        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
                            <h3 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Seuil de Rentabilité (simulation)</h3>
                            <p className="text-2xl font-bold text-emerald-700 mt-1">
                                {isFinite(seuilRentabilite) && seuilRentabilite > 0 ? Math.ceil(seuilRentabilite).toLocaleString() : "—"} unités
                            </p>
                            <p className="text-sm text-emerald-600 mt-0.5">
                                soit {isFinite(seuilRentabilite) ? formatCurrency(seuilRentabilite * simPrix) : "—"} de chiffre d&apos;affaires
                            </p>
                            <div className="mt-3 flex items-center gap-2"><Activity className="h-4 w-4 text-emerald-500" />
                                <span className="text-xs text-emerald-600">Marge unitaire : {formatCurrency(simPrix - simCV)}</span>
                            </div>
                        </div>

                        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4">
                            <p className="text-xs font-bold text-indigo-800 uppercase">Seuil (données réelles)</p>
                            <p className="text-lg font-bold text-indigo-700 mt-1">{seuilCA === undefined ? "Non calculable" : formatCurrency(seuilCA)}</p>
                            <p className="text-xs text-indigo-600 mt-0.5">
                                Charges fixes ({montant(chargesFixes)}) ÷ taux de marge sur coûts variables ({pourcent(tauxMcvGlobal)})
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-card border border-border rounded-xl p-4">
                                <p className="text-xs text-muted-foreground">Taux de marge sur coûts variables simulé</p>
                                <p className="text-lg font-bold text-indigo-600">{simPrix > 0 ? (((simPrix - simCV) / simPrix) * 100).toFixed(1) : 0}%</p>
                            </div>
                            <div className="bg-card border border-border rounded-xl p-4">
                                <p className="text-xs text-muted-foreground">Taux de marge sur coûts variables réel</p>
                                <p className="text-lg font-bold text-primary">{pourcent(tauxMcvGlobal)}</p>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-2 bg-card rounded-2xl border border-border p-5 shadow-sm">
                        <h3 className="text-sm font-bold mb-4">Graphique du Seuil de Rentabilité (Point Mort)</h3>
                        <div className="h-[350px] w-full">
                            {isFinite(seuilRentabilite) && simPrix > simCV && simChart.length > 0 ? (
                                <ChartContainer height={350}>
                                    <LineChart data={simChart}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                                        <XAxis dataKey="q" tickFormatter={(v) => `${v}u`} tick={{ fontSize: 11 }} />
                                        <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                                        <Tooltip formatter={(v: number) => formatCurrency(v)} labelFormatter={(l) => `Quantité : ${l}`} />
                                        <ReferenceLine x={Math.round(seuilRentabilite)} stroke="hsl(var(--destructive))" strokeDasharray="5 5"
                                            label={{ position: "top", value: "Seuil", fontSize: 10, fill: "hsl(var(--destructive))" }} />
                                        <Line type="monotone" dataKey="CA" name="Chiffre d'affaires" stroke="#10b981" strokeWidth={2} dot={false} />
                                        <Line type="monotone" dataKey="CTotal" name="Coût Total" stroke="#ef4444" strokeWidth={2} dot={false} />
                                    </LineChart>
                                </ChartContainer>
                            ) : (
                                <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                                    Entrez un prix de vente supérieur au coût variable unitaire, et des charges fixes
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

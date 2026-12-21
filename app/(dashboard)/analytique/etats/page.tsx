"use client";

import { useState, useMemo } from "react";
import { formatCurrency } from "@/lib/utils";
import { FileText, Download, Printer, Filter, ChevronDown, CheckCircle2 } from "lucide-react";
import { PieChart, Pie, Cell, Tooltip, Legend } from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { useEtatsAnalytiquesApi } from "@/hooks/use-etats-analytiques-api";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";
import { DataNotice } from "@/components/analytique/data-notice";
import { moins } from "@/lib/analytique/couts-calculs";

const NON_RENSEIGNE = "non renseigné";
const montant = (v?: number) => (v === undefined ? NON_RENSEIGNE : formatCurrency(v));

const COLORS = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#ef4444"];

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function EtatsReportingPage() {
    const {
        periodes,
        periodeId,
        setPeriodeId,
        selectedPeriode,
        produits,
        totaux,
        repartition,
        lignesConcordance,
        concordance,
        loading,
        error,
        ecrituresValideesCount,
    } = useEtatsAnalytiquesApi();

    const [reportType, setReportType] = useState<"resultats" | "repartition" | "concordance">("resultats");
    const [showDropdown, setShowDropdown] = useState(false);

    const pieData = useMemo(() => {
        const total = (nature: string) =>
            repartition.filter((c) => c.nature.includes(nature)).reduce((s, c) => s + c.montant, 0);
        return [
            { name: "Centres principaux", value: total("PRINCIPAL") },
            { name: "Centres auxiliaires", value: total("AUXILIAIRE") },
        ].filter((part) => part.value > 0);
    }, [repartition]);

    const totalChargesVentilees = useMemo(() => repartition.reduce((s, c) => s + c.montant, 0), [repartition]);
    const noData = produits.length === 0;

    if (loading && periodes.length === 0) {
        return <CustomPageLoader message="Chargement des états analytiques..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />

            {/* En-tête */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
                <div>
                    <h1 className="text-2xl font-bold">États Analytiques & Reporting</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">Génération et exportation des états financiers analytiques (BF-06)</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => window.print()}
                        className="flex items-center gap-2 px-4 py-2 border border-border rounded-xl text-sm font-medium hover:bg-secondary transition-colors">
                        <Printer className="h-4 w-4" /> Imprimer
                    </button>
                    <button onClick={() => window.print()}
                        className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors">
                        <Download className="h-4 w-4" /> Exporter PDF
                    </button>
                </div>
            </div>

            {/* Barre de filtres */}
            <div className="bg-card rounded-2xl border border-border p-3 shadow-sm flex items-center gap-3 flex-wrap print:hidden">
                <Filter className="h-5 w-5 text-muted-foreground ml-2 flex-shrink-0" />
                <div className="flex border border-border rounded-xl overflow-hidden">
                    {(["resultats", "repartition", "concordance"] as const).map((id) => {
                        const labels = { resultats: "Compte de Résultats", repartition: "Synthèse Répartition", concordance: "Concordance comptabilité générale / analytique" };
                        return (
                            <button key={id} onClick={() => setReportType(id)}
                                className={`px-3 py-2 text-sm font-medium transition-colors ${reportType === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
                                {labels[id]}
                            </button>
                        );
                    })}
                </div>
                <div className="w-px h-8 bg-border flex-shrink-0" />
                {/* Sélecteur de période */}
                <div className="relative">
                    <button onClick={() => setShowDropdown((v) => !v)}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-border rounded-xl hover:bg-secondary min-w-[200px]">
                        <span>Période : {selectedPeriode?.libelle ?? "—"}</span>
                        <ChevronDown className="h-4 w-4 text-muted-foreground ml-auto" />
                    </button>
                    {showDropdown && (
                        <div className="absolute top-full mt-1 left-0 z-20 bg-card border border-border rounded-xl shadow-lg min-w-[220px] overflow-hidden">
                            {periodes.map((p) => (
                                <button key={p.id}
                                    onClick={() => { setPeriodeId(p.id); setShowDropdown(false); }}
                                    className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-2 hover:bg-secondary transition-colors ${p.id === periodeId ? "bg-primary/10 text-primary font-semibold" : ""}`}>
                                    <span>{p.libelle}</span>
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${p.statut === "CLOTURE" ? "bg-muted text-muted-foreground" : p.statut === "EN_COURS" ? "bg-emerald-100 text-emerald-700" : "bg-cyan-100 text-cyan-700"}`}>
                                        {p.statut}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Pas de données */}
            {noData && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center">
                    <p className="text-sm font-semibold text-amber-800">Aucun produit pour la période &ldquo;{selectedPeriode?.libelle}&rdquo;.</p>
                    <p className="text-xs text-amber-600 mt-1">Sélectionnez une autre période ou enregistrez des coûts produits.</p>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════
                ÉTAT 1 : Compte de Résultat Analytique
            ═══════════════════════════════════════════════════════════ */}
            {reportType === "resultats" && !noData && (
                <div className="space-y-4" id="print-resultats">
                    <div className="bg-card border border-border rounded-2xl shadow-sm p-6 text-center">
                        <h2 className="text-xl font-bold">ÉTAT 1 : Compte de Résultat Analytique</h2>
                        <p className="text-sm text-muted-foreground mt-1">
                            Période : {selectedPeriode?.libelle} — Édité le {new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}
                        </p>
                    </div>

                    <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/50 border-b border-border">
                                    <tr>
                                        <th className="px-5 py-3 text-left font-semibold text-muted-foreground uppercase text-xs">Désignation</th>
                                        {produits.map((p) => (
                                            <th key={p.id} className="px-5 py-3 text-right font-semibold text-muted-foreground uppercase text-xs">{p.produit}</th>
                                        ))}
                                        <th className="px-5 py-3 text-right font-semibold text-indigo-600 uppercase text-xs">Total Ligne</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b border-border/50">
                                        <td className="px-5 py-3 font-medium">Chiffre d&apos;Affaires</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right font-mono text-emerald-700">{montant(p.CA)}</td>)}
                                        <td className="px-5 py-3 text-right font-mono font-bold text-indigo-700">{montant(totaux.CA)}</td>
                                    </tr>
                                    <tr className="border-b border-border/50 text-muted-foreground">
                                        <td className="px-5 py-3">(-) Coûts Variables</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right font-mono">{montant(p.CV)}</td>)}
                                        <td className="px-5 py-3 text-right font-mono font-bold">{montant(totaux.CV)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border font-bold">
                                        <td className="px-5 py-3">Marge sur Coût Variable</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right font-mono">{montant(moins(p.CA, p.CV))}</td>)}
                                        <td className="px-5 py-3 text-right font-mono text-indigo-700">{montant(totaux.MCV)}</td>
                                    </tr>
                                    <tr className="border-b border-border/50 text-muted-foreground">
                                        <td className="px-5 py-3">(-) Coûts Fixes Spécifiques</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right font-mono">{montant(p.CFspec)}</td>)}
                                        <td className="px-5 py-3 text-right font-mono font-bold">{montant(totaux.CFspec)}</td>
                                    </tr>
                                    <tr className="border-b-2 border-border font-bold">
                                        <td className="px-5 py-3 text-violet-700">Marge sur Coût Spécifique</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right font-mono text-violet-700">{montant(moins(p.CA, p.CV, p.CFspec))}</td>)}
                                        <td className="px-5 py-3 text-right font-mono text-violet-700">{montant(moins(totaux.MCV, totaux.CFspec))}</td>
                                    </tr>
                                    <tr className="border-b-2 border-dashed border-border">
                                        <td className="px-5 py-3">(-) Charges fixes communes</td>
                                        {produits.map((p) => <td key={p.id} className="px-5 py-3 text-right text-muted-foreground">—</td>)}
                                        <td className="px-5 py-3 text-right font-mono text-rose-600 bg-rose-50/50">{montant(totaux.CFcommunes)}</td>
                                    </tr>
                                    <tr className={(totaux.resultat ?? 0) >= 0 ? "bg-emerald-50" : "bg-rose-50"}>
                                        <td className="px-5 py-4 font-bold text-base">RÉSULTAT ANALYTIQUE</td>
                                        {produits.map((p) => {
                                            const res = moins(p.CA, p.coutRevient);
                                            return <td key={p.id} className={`px-5 py-4 text-right font-mono font-bold ${(res ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{montant(res)}</td>;
                                        })}
                                        <td className={`px-5 py-4 text-right font-mono font-bold text-lg ${(totaux.resultat ?? 0) >= 0 ? "text-emerald-800" : "text-rose-700"}`}>{montant(totaux.resultat)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div className="bg-muted/30 border border-border rounded-xl p-3 text-xs text-muted-foreground">
                        <strong>Lecture :</strong> le résultat d&apos;un produit est son chiffre d&apos;affaires moins son coût de revient complet. Les
                        charges fixes communes sont la part des coûts de revient qui n&apos;est ni variable ni propre à un produit.
                        « {NON_RENSEIGNE} » : montant à saisir dans Coûts complets.
                    </div>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════
                ÉTAT 2 : Synthèse Répartition
            ═══════════════════════════════════════════════════════════ */}
            {reportType === "repartition" && (
                <div className="space-y-4" id="print-repartition">
                    <div className="bg-card border border-border rounded-2xl shadow-sm p-4 text-center">
                        <h2 className="text-lg font-bold">ÉTAT 2 : Synthèse des Charges par Centres d&apos;Analyse</h2>
                        <p className="text-sm text-muted-foreground mt-1">
                            Période : {selectedPeriode?.libelle} · {ecrituresValideesCount} écriture(s) analytique(s) validée(s)
                        </p>
                    </div>

                    {repartition.length === 0 ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center">
                            <p className="text-sm text-amber-800 font-semibold">Aucune charge ventilée ni écriture analytique validée pour cette période.</p>
                            <p className="text-xs text-amber-600 mt-1">Ventilez une charge ou validez une écriture analytique pour remplir cet état.</p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-card border border-border rounded-2xl shadow-sm p-6 text-center">
                                    <FileText className="h-8 w-8 text-primary mx-auto mb-3 opacity-50" />
                                    <h3 className="text-base font-bold mb-2">Répartition par nature de centre</h3>
                                    <ChartContainer height={250}>
                                        <PieChart>
                                            <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={2} dataKey="value">
                                                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                            </Pie>
                                            <Tooltip formatter={(v: number) => formatCurrency(v)} />
                                            <Legend />
                                        </PieChart>
                                    </ChartContainer>
                                </div>

                                <div className="bg-card border border-border rounded-2xl shadow-sm p-6 space-y-4">
                                    <h3 className="text-base font-bold">Détail par centre d&apos;analyse</h3>
                                    {repartition.map((c) => {
                                        const pct = totalChargesVentilees > 0 ? (c.montant / totalChargesVentilees) * 100 : 0;
                                        const isPrincipal = c.nature.includes("PRINCIPAL");
                                        return (
                                            <div key={c.id} className="space-y-1.5">
                                                <div className="flex justify-between text-sm">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-medium">{c.libelle}</span>
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isPrincipal ? "bg-indigo-100 text-indigo-700" : "bg-cyan-100 text-cyan-700"}`}>
                                                            {isPrincipal ? "Principal" : "Auxiliaire"}
                                                        </span>
                                                    </div>
                                                    <span className="font-mono text-muted-foreground">{formatCurrency(c.montant)}</span>
                                                </div>
                                                <div className="text-xs text-muted-foreground">Unité d&apos;œuvre : {c.uniteOeuvre}</div>
                                                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                                    <div className={`h-full rounded-full transition-all ${isPrincipal ? "bg-indigo-500" : "bg-cyan-500"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                                                </div>
                                                <div className="text-right text-xs text-muted-foreground">{pct.toFixed(1)}%</div>
                                            </div>
                                        );
                                    })}
                                    <div className="mt-2 pt-3 border-t border-border flex items-center justify-between bg-emerald-50 p-3 rounded-xl border-emerald-200 text-emerald-700">
                                        <span className="flex items-center gap-2 font-bold text-sm"><CheckCircle2 className="h-4 w-4" /> Total ventilé</span>
                                        <span className="font-mono text-sm font-bold">{formatCurrency(totalChargesVentilees)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                                <div className="px-5 py-3 border-b border-border bg-muted/20">
                                    <h3 className="text-sm font-bold">Tableau détaillé — {selectedPeriode?.libelle}</h3>
                                </div>
                                <table className="w-full text-sm">
                                    <thead className="bg-muted/50 border-b border-border">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Centre</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Nature</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Unité d&apos;Œuvre</th>
                                            <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">Montant</th>
                                            <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">%</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {repartition.map((c) => {
                                            const pct = totalChargesVentilees > 0 ? (c.montant / totalChargesVentilees) * 100 : 0;
                                            return (
                                                <tr key={c.id} className="border-b border-border/30 hover:bg-secondary/20">
                                                    <td className="px-4 py-3 font-medium">{c.libelle}</td>
                                                    <td className="px-4 py-3 text-muted-foreground text-xs">{c.nature}</td>
                                                    <td className="px-4 py-3 text-muted-foreground text-xs">{c.uniteOeuvre}</td>
                                                    <td className="px-4 py-3 text-right font-mono">{formatCurrency(c.montant)}</td>
                                                    <td className="px-4 py-3 text-right text-muted-foreground text-xs">{pct.toFixed(1)}%</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot className="bg-muted/30 border-t border-border font-bold">
                                        <tr>
                                            <td colSpan={3} className="px-4 py-3">Total charges ventilées</td>
                                            <td className="px-4 py-3 text-right font-mono text-primary">{formatCurrency(totalChargesVentilees)}</td>
                                            <td className="px-4 py-3 text-right text-muted-foreground">100%</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════
                ÉTAT 3 : Concordance Globale
            ═══════════════════════════════════════════════════════════ */}
            {reportType === "concordance" && (
                <div className="space-y-4" id="print-concordance">
                    <div className="bg-card border border-border rounded-2xl shadow-sm p-4 text-center">
                        <h2 className="text-lg font-bold">ÉTAT 3 : Concordance comptabilité générale / analytique — {selectedPeriode?.libelle}</h2>
                        <p className="text-sm text-muted-foreground mt-1">Rapprochement entre le résultat de la comptabilité générale et le résultat analytique reconstitué</p>
                    </div>

                    {!concordance.periodeCG ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center">
                            <p className="text-sm text-amber-800 font-semibold">Aucune période de comptabilité générale liée à cette période analytique.</p>
                            <p className="text-xs text-amber-600 mt-1">Les périodes se créent en comptabilité générale, avec l&apos;exercice.</p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {[
                                    { label: "Produits comptabilité générale", val: concordance.totalProduitsCG, color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
                                    { label: "Charges comptabilité générale", val: concordance.totalChargesCG, color: "text-rose-600", bg: "bg-rose-50 border-rose-200" },
                                    { label: "Résultat net comptabilité générale", val: concordance.resultCG, color: concordance.resultCG >= 0 ? "text-indigo-700" : "text-rose-600", bg: "bg-indigo-50 border-indigo-200" },
                                ].map((k) => (
                                    <div key={k.label} className={`rounded-2xl border p-5 shadow-sm ${k.bg}`}>
                                        <p className="text-xs font-semibold text-muted-foreground uppercase">{k.label}</p>
                                        <p className={`text-2xl font-bold mt-1 ${k.color}`}>{formatCurrency(k.val)}</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">Période comptabilité générale : {concordance.periodeCG.libelle}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                                <div className="px-5 py-3 border-b border-border bg-muted/20">
                                    <h3 className="text-sm font-bold">Tableau de passage comptabilité générale → analytique</h3>
                                </div>
                                <table className="w-full text-sm">
                                    <thead className="bg-muted/50 border-b border-border">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Type</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Libellé</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase hidden md:table-cell">Description</th>
                                            <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground uppercase">Signe</th>
                                            <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">Montant</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr className="border-b-2 border-border bg-muted/10 font-bold">
                                            <td className="px-4 py-3 text-xs text-muted-foreground">DÉPART</td>
                                            <td className="px-4 py-3">Résultat net Comptabilité Générale</td>
                                            <td className="px-4 py-3 hidden md:table-cell" />
                                            <td className="px-4 py-3 text-center text-muted-foreground">—</td>
                                            <td className="px-4 py-3 text-right font-mono text-indigo-700">{formatCurrency(concordance.resultCG)}</td>
                                        </tr>
                                        {lignesConcordance.map((l) => (
                                            <tr key={l.id} className="border-b border-border/30 hover:bg-secondary/20">
                                                <td className="px-4 py-2.5 text-xs text-muted-foreground">{l.type}</td>
                                                <td className="px-4 py-2.5 font-medium">{l.label}</td>
                                                <td className="px-4 py-2.5 text-xs text-muted-foreground hidden md:table-cell">{l.description}</td>
                                                <td className={`px-4 py-2.5 text-center font-bold text-lg ${l.signe === "+" ? "text-emerald-600" : "text-rose-500"}`}>{l.signe}</td>
                                                <td className={`px-4 py-2.5 text-right font-mono ${l.signe === "+" ? "text-emerald-700" : "text-rose-600"}`}>{formatCurrency(l.montant)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="border-t-2 border-border">
                                        <tr className="bg-indigo-50">
                                            <td colSpan={2} className="px-4 py-4 font-bold text-indigo-900 text-base">Résultat analytique reconstitué (depuis comptabilité générale)</td>
                                            <td className="hidden md:table-cell" />
                                            <td className="px-4 py-4 text-center text-indigo-700 font-semibold">=</td>
                                            <td className={`px-4 py-4 text-right font-mono font-bold text-lg ${concordance.resultCA >= 0 ? "text-indigo-700" : "text-rose-600"}`}>{formatCurrency(concordance.resultCA)}</td>
                                        </tr>
                                        {!noData && (
                                            <tr className="bg-emerald-50">
                                                <td colSpan={2} className="px-4 py-3 font-bold text-emerald-900 text-sm">Somme des résultats par produit</td>
                                                <td className="hidden md:table-cell" />
                                                <td />
                                                <td className={`px-4 py-3 text-right font-mono font-bold ${(concordance.resultatAnalytiqueProduits ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{montant(concordance.resultatAnalytiqueProduits)}</td>
                                            </tr>
                                        )}
                                        {!noData && (
                                            <tr className="border-t border-border">
                                                <td colSpan={2} className="px-4 py-3 text-sm text-muted-foreground">Écart de concordance</td>
                                                <td className="hidden md:table-cell" />
                                                <td />
                                                <td className={`px-4 py-3 text-right font-mono font-semibold ${concordance.concordanceOk ? "text-emerald-600" : "text-amber-600"}`}>
                                                    {concordance.ecartVerif === undefined ? "à vérifier" : formatCurrency(Math.abs(concordance.ecartVerif))}
                                                    {concordance.concordanceOk && " ✓"}
                                                </td>
                                            </tr>
                                        )}
                                    </tfoot>
                                </table>
                            </div>

                            {concordance.totalNonInc > 0 && (
                                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between">
                                    <div>
                                        <p className="text-sm font-semibold text-amber-800">Charges non incorporables détectées sur cette période</p>
                                        <p className="text-xs text-amber-600 mt-0.5">Ces charges figurent en comptabilité générale mais sont exclues du calcul analytique.</p>
                                    </div>
                                    <span className="text-lg font-bold text-amber-700 font-mono">{formatCurrency(concordance.totalNonInc)}</span>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* CSS print */}
            <style dangerouslySetInnerHTML={{
                __html: `@media print {
  .print\\:hidden { display: none !important; }
  #print-resultats, #print-repartition, #print-concordance { display: block; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`}} />
        </div>
    );
}

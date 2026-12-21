"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";
import { Tooltip as RechartsTooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, ReferenceLine } from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { AlertTriangle, Calculator, Activity } from "lucide-react";
import { useCoutsAnalytiquesApi } from "@/hooks/use-couts-analytiques-api";
import { computeImputationRow } from "@/lib/analytique/couts-calculs";
import type { LigneImputationRationnelle } from "@/lib/analytique/couts-calculs";
import { saveImputationRows } from "@/lib/analytique/methodes-couts-store";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";
import { DataNotice } from "@/components/analytique/data-notice";

const nombre = (saisie: string) => (saisie === "" ? undefined : Math.max(0, Number(saisie)));

export default function ImputationRationnellePage() {
    const {
        periodes,
        periodeId,
        setPeriodeId,
        imputationRows,
        loading,
        error,
    } = useCoutsAnalytiquesApi();

    const [data, setData] = useState<LigneImputationRationnelle[]>([]);

    useEffect(() => {
        setData(imputationRows);
    }, [imputationRows]);

    const persist = (rows: LigneImputationRationnelle[]) => {
        setData(rows);
        saveImputationRows(periodeId, rows);
    };

    const updateRow = (centreId: string, field: "actNormale" | "actReelle" | "chFixes", value: number | undefined) => {
        persist(data.map((r) => (r.centreId === centreId ? { ...r, [field]: value } : r)));
    };

    const processedData = data.map(computeImputationRow);
    const lignesCalculees = processedData.filter((r) => r.diff !== undefined);
    const totalDiff = lignesCalculees.reduce((s, r) => s + (r.diff ?? 0), 0);
    const nonCalculees = processedData.length - lignesCalculees.length;

    const chartData = lignesCalculees.map((r) => ({
        name: r.centre,
        "Charges fixes imputées": r.cfImputees,
        "Charges fixes réelles": r.chFixes,
    }));

    if (loading && data.length === 0) {
        return <CustomPageLoader message="Chargement de l'imputation rationnelle..." />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <DataNotice message={error} />
            <DataNotice>
                Les activités et charges fixes saisies ici sont gardées sur cet appareil. Les charges fixes proposées sont
                le total des écritures analytiques validées du centre : corrigez-les pour ne garder que la part fixe.
            </DataNotice>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">Imputation Rationnelle des Charges Fixes</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Neutralisation de l&apos;impact des variations d&apos;activité selon le taux d&apos;activité normale (Axe 3)
                    </p>
                </div>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm flex flex-col">
                    <div className="p-4 border-b border-border bg-indigo-50/50 flex items-center gap-2">
                        <Calculator className="h-4 w-4 text-indigo-600" />
                        <h3 className="text-sm font-bold text-indigo-900">Tableau d&apos;Imputation Rationnelle</h3>
                    </div>
                    <div className="overflow-x-auto flex-1 p-0">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/50 border-b border-border">
                                <tr>
                                    <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Centre</th>
                                    <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Activité normale</th>
                                    <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Activité réelle</th>
                                    <th className="px-4 py-3 text-center font-semibold text-indigo-600">Coeff. (AR/AN)</th>
                                    <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Charges fixes réelles</th>
                                    <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Charges fixes imputées</th>
                                </tr>
                            </thead>
                            <tbody>
                                {processedData.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                                            Créez d&apos;abord vos centres d&apos;analyse.
                                        </td>
                                    </tr>
                                )}
                                {processedData.map((row) => (
                                    <tr key={row.centreId} className="border-b border-border/50 hover:bg-secondary/20">
                                        <td className="px-4 py-3 font-medium">{row.centre}</td>
                                        <td className="px-4 py-3 text-right">
                                            <input
                                                type="number"
                                                min="0"
                                                aria-label={`Activité normale, ${row.centre}`}
                                                className="w-20 text-right border border-border rounded-lg px-2 py-1 text-sm"
                                                value={row.actNormale ?? ""}
                                                onChange={(e) => updateRow(row.centreId, "actNormale", nombre(e.target.value))}
                                            />
                                            <span className="text-xs text-muted-foreground ml-1">{row.unite}</span>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <input
                                                type="number"
                                                min="0"
                                                aria-label={`Activité réelle, ${row.centre}`}
                                                className="w-20 text-right border border-cyan-200 rounded-lg px-2 py-1 text-sm font-medium text-cyan-700"
                                                value={row.actReelle ?? ""}
                                                onChange={(e) => updateRow(row.centreId, "actReelle", nombre(e.target.value))}
                                            />
                                            <span className="text-xs text-muted-foreground ml-1">{row.unite}</span>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {row.coeff === undefined ? (
                                                <span className="text-xs text-muted-foreground">à compléter</span>
                                            ) : <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${row.coeff < 1 ? "bg-amber-100 text-amber-700" : row.coeff > 1 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700"}`}>
                                                {(row.coeff * 100).toFixed(0)}%
                                            </span>}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <input
                                                type="number"
                                                min="0"
                                                aria-label={`Charges fixes, ${row.centre}`}
                                                className="w-28 text-right border border-border rounded-lg px-2 py-1 text-sm font-mono"
                                                value={row.chFixes || ""}
                                                onChange={(e) => updateRow(row.centreId, "chFixes", nombre(e.target.value) ?? 0)}
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono text-indigo-700 font-medium">{row.cfImputees === undefined ? "—" : formatCurrency(row.cfImputees)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="bg-muted/30 p-4 border-t border-border flex justify-between items-center">
                        <div className="flex items-center gap-2 text-sm">
                            <Activity className="h-4 w-4 text-indigo-600" />
                            <span className="font-medium">
                                Écart global (sous-activité / suractivité)
                                {nonCalculees > 0 && (
                                    <span className="block text-xs font-normal text-muted-foreground">
                                        {nonCalculees} centre(s) sans activité, non comptés
                                    </span>
                                )}
                            </span>
                        </div>
                        <span className={`font-bold font-mono ${totalDiff > 0 ? "text-amber-700" : totalDiff < 0 ? "text-emerald-700" : "text-slate-700"}`}>
                            {formatCurrency(totalDiff)}
                        </span>
                    </div>
                </div>

                <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                    <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        Visualisation des écarts d&apos;activité
                    </h3>
                    <ChartContainer height={288} className="h-72">
                        <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <RechartsTooltip formatter={(v: number) => formatCurrency(v)} />
                            <Legend />
                            <ReferenceLine y={0} stroke="#94a3b8" />
                            <Bar dataKey="Charges fixes imputées" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="Charges fixes réelles" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ChartContainer>
                </div>
            </div>
        </div>
    );
}

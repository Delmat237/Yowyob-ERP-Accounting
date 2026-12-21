"use client";

import { useMemo, useState } from "react";
import type { CoutProduit, MethodeStock } from "@/lib/analytique/types";
import { formatCurrency } from "@/lib/utils";
import { Target, Package, Factory, ShoppingCart, Plus, Pencil, Trash2 } from "lucide-react";
import { FloatingModal } from "@/components/ui/floating-modal";
import { ConfirmDialog } from "@/components/analytique/confirm-dialog";
import { CoutProduitForm } from "@/components/analytique/cout-produit-form";
import { DataNotice } from "@/components/analytique/data-notice";
import { useCoutsAnalytiquesApi } from "@/hooks/use-couts-analytiques-api";
import { moins } from "@/lib/analytique/couts-calculs";
import { calculerTableauStock, quantiteDisponible } from "@/lib/analytique/stock-calculs";
import {
    listMouvementsStockMap,
    saveMouvementsStockMap,
    type MouvementStock,
} from "@/lib/analytique/methodes-couts-store";
import { CustomPageLoader } from "@/components/ui/custom-page-loader";

/** Lignes d'une fiche de coût. Un montant inconnu est écrit « non renseigné », jamais estimé. */
function FicheCout({ titre, total, totalLabel, lignes }: {
  titre: string;
  total: number;
  totalLabel: string;
  lignes: { label: string; val?: number }[];
}) {
  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="text-sm font-bold mb-3 pb-2 border-b border-border">{titre}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="text-left py-1">Composante</th>
            <th className="text-right py-1">Montant</th>
            <th className="text-right py-1">%</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map(({ label, val }) => (
            <tr key={label} className="border-b border-border/30">
              <td className="py-2 text-muted-foreground">{label}</td>
              <td className="py-2 text-right font-mono">
                {val === undefined ? <span className="font-sans text-muted-foreground">non renseigné</span> : formatCurrency(val)}
              </td>
              <td className="py-2 text-right text-xs text-muted-foreground">
                {val === undefined || total === 0 ? "—" : `${((val / total) * 100).toFixed(1)}%`}
              </td>
            </tr>
          ))}
          <tr className="font-bold bg-muted/20">
            <td className="py-2.5">{totalLabel}</td>
            <td className="py-2.5 text-right text-primary">{formatCurrency(total)}</td>
            <td className="py-2.5 text-right text-xs">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const TABS = ["Coût d'achat", "Coût de production", "Coût de revient"] as const;
type TabType = typeof TABS[number];
const FORM_EMPTY = { date: "", libelle: "", type: "ENTREE" as "ENTREE" | "SORTIE", quantite: 0, prixUnitaire: 0 };

export default function CoutsCompletsPage() {
  const {
    produits,
    saveProduit,
    removeProduit,
    periodes,
    periodeId,
    setPeriodeId,
    loading,
    error,
  } = useCoutsAnalytiquesApi();

  const [tab, setTab] = useState<TabType>("Coût d'achat");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [methodeSimulee, setMethodeSimulee] = useState<MethodeStock | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [produitModal, setProduitModal] = useState<{ initial?: CoutProduit } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_EMPTY);
  const [mouvementsMap, setMouvementsMap] = useState<Record<string, MouvementStock[]>>(listMouvementsStockMap);

  const selectedProduit = produits.find((p) => p.id === selectedId) ?? produits[0];
  const methode = methodeSimulee ?? selectedProduit?.methodeStock ?? "CUMP";
  const mouvements = useMemo(
    () => (selectedProduit ? (mouvementsMap[selectedProduit.id] ?? []) : []),
    [mouvementsMap, selectedProduit],
  );
  const tableau = useMemo(() => calculerTableauStock(mouvements, methode), [mouvements, methode]);

  const dernierLigne = tableau[tableau.length - 1];
  const stockFinalQte = dernierLigne?.stockQte ?? 0;
  const stockFinalVal = dernierLigne?.stockVal ?? 0;
  const totalEntrees = tableau.reduce((s, l) => s + l.entreeQte * l.entreePrix, 0);
  const totalSorties = tableau.reduce((s, l) => s + l.sortieQte * l.sortiePrix, 0);
  const disponible = form.date ? quantiteDisponible(mouvements, form.date) : 0;
  const sortieTropGrande = form.type === "SORTIE" && !!form.date && form.quantite > disponible;
  const resultat = selectedProduit && moins(selectedProduit.chiffreAffaires, selectedProduit.coutRevient);

  const enregistrerMouvements = (liste: MouvementStock[]) => {
    if (!selectedProduit) return;
    const map = { ...mouvementsMap, [selectedProduit.id]: liste };
    setMouvementsMap(map);
    saveMouvementsStockMap(map);
  };

  function ajouterMouvement() {
    if (!selectedProduit || !form.date || !form.libelle || form.quantite <= 0 || sortieTropGrande) return;
    const mouvement: MouvementStock = {
      id: `${selectedProduit.id}-${Date.now()}`,
      date: form.date,
      libelle: form.libelle,
      type: form.type,
      quantite: form.quantite,
      prixUnitaire: form.type === "SORTIE" ? 0 : form.prixUnitaire,
    };
    enregistrerMouvements([...mouvements, mouvement].sort((a, b) => a.date.localeCompare(b.date)));
    setForm(FORM_EMPTY);
    setShowModal(false);
  }

  function handleProduitSelect(p: CoutProduit) {
    setSelectedId(p.id);
    setMethodeSimulee(null);
  }

  if (loading && produits.length === 0) {
    return <CustomPageLoader message="Chargement des coûts complets..." />;
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      <DataNotice message={error} />
      {produitModal && (
        <CoutProduitForm
          initial={produitModal.initial}
          periodeId={periodeId}
          periodeLibelle={periodes.find((p) => p.id === periodeId)?.libelle}
          onClose={() => setProduitModal(null)}
          onSave={(data) => saveProduit(data).then((saved) => setSelectedId(saved.id))}
        />
      )}
      {deleteId && (
        <ConfirmDialog
          title="Supprimer le coût de ce produit ?"
          onClose={() => setDeleteId(null)}
          onConfirm={() => {
            removeProduit(deleteId).then(() => setDeleteId(null)).catch(() => undefined);
          }}
        >
          <p className="text-sm text-muted-foreground">
            Ses montants de la période disparaîtront aussi des coûts partiels, des états et de la concordance.
          </p>
        </ConfirmDialog>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Coûts Complets</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Méthode des sections homogènes — Coût d&apos;achat, production et revient (Axe 1)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <button
            onClick={() => setProduitModal({})}
            disabled={!periodeId}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Nouveau produit
          </button>
        </div>
      </div>

      {!selectedProduit ? (
        <div className="rounded-2xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
          Aucun coût de produit saisi pour cette période. Ajoutez un produit pour voir son coût d&apos;achat, de
          production et de revient.
        </div>
      ) : (
        <>

      <div className="flex gap-3 flex-wrap">
        {produits.map((p) => (
          <button key={p.id} onClick={() => handleProduitSelect(p)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${selectedProduit.id === p.id ? "bg-primary text-primary-foreground border-primary shadow-sm" : "border-border text-muted-foreground hover:bg-secondary"}`}>
            <Package className="h-4 w-4" />{p.produitLibelle}<span className="text-[10px] font-mono opacity-70">{p.methodeStock}</span>
          </button>
        ))}
        <button
          onClick={() => setProduitModal({ initial: selectedProduit })}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-sm hover:bg-secondary"
        >
          <Pencil className="h-4 w-4" /> Modifier
        </button>
        <button
          onClick={() => setDeleteId(selectedProduit.id)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-sm text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" /> Supprimer
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Coût d'achat", val: selectedProduit.coutAchat, icon: ShoppingCart, color: "bg-cyan-100 text-cyan-600", desc: "Matières et frais d'achat" },
          { label: "Coût de production", val: selectedProduit.coutProduction, icon: Factory, color: "bg-indigo-100 text-indigo-600", desc: "Achat + main-d'œuvre + atelier" },
          { label: "Coût de revient", val: selectedProduit.coutRevient, icon: Target, color: "bg-emerald-100 text-emerald-600", desc: "Production + distribution" },
        ].map((c) => (
          <div key={c.label} className="bg-card rounded-2xl border border-border p-5 shadow-sm">
            <div className={`p-2.5 rounded-xl w-fit ${c.color} mb-3`}><c.icon className="h-5 w-5" /></div>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(c.val)}</p>
            <p className="text-sm font-semibold text-foreground/80 mt-0.5">{c.label}</p>
            <p className="text-xs text-muted-foreground">{c.desc}</p>
          </div>
        ))}
      </div>

      <div className="flex border-b border-border gap-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Coût d'achat" && (
        <div className="space-y-4">
          <DataNotice>
            Le tableau de stock ci-dessous est une simulation gardée sur cet appareil. Il ne change ni le coût
            d&apos;achat du produit ni la comptabilité.
          </DataNotice>
          <div>
            <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
              <h3 className="text-sm font-bold mb-3 pb-2 border-b border-border">Méthode de valorisation des stocks</h3>
              <div className="flex gap-2 mb-4">
                {(["CUMP", "FIFO", "LIFO"] as MethodeStock[]).map((m) => (
                  <button key={m} onClick={() => setMethodeSimulee(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${methode === m ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-secondary"}`}>
                    {m === "CUMP"
                      ? "Coût unitaire moyen pondéré"
                      : m === "FIFO"
                        ? "Premier entré, premier sorti"
                        : "Dernier entré, premier sorti"}
                  </button>
                ))}
              </div>
              <div className="text-xs text-muted-foreground space-y-2">
                <p><strong>Coût unitaire moyen pondéré :</strong> recalculé après chaque entrée.</p>
                <p><strong>Premier entré, premier sorti :</strong> valorise les sorties aux premières entrées.</p>
                <p><strong>Dernier entré, premier sorti :</strong> sorties valorisées aux dernières entrées.</p>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 pt-3 border-t border-border">
                <div className="text-center"><p className="text-xs text-muted-foreground">Total entrées</p><p className="text-sm font-bold text-cyan-700">{formatCurrency(totalEntrees)}</p></div>
                <div className="text-center"><p className="text-xs text-muted-foreground">Total sorties</p><p className="text-sm font-bold text-rose-600">{formatCurrency(totalSorties)}</p></div>
                <div className="text-center"><p className="text-xs text-muted-foreground">Stock final</p><p className="text-sm font-bold text-emerald-700">{stockFinalQte} u</p><p className="text-xs font-mono text-emerald-600">{formatCurrency(stockFinalVal)}</p></div>
              </div>
            </div>
          </div>

          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-bold">Simulation de stock — {selectedProduit.produitLibelle} ({methode})</h3>
              <button onClick={() => setShowModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-medium hover:bg-primary/90">
                <Plus className="h-3.5 w-3.5" /> Nouveau mouvement
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 text-left">Date</th>
                    <th className="px-4 py-2.5 text-left">Libellé</th>
                    <th className="px-3 py-2.5 text-right">Qté E.</th>
                    <th className="px-3 py-2.5 text-right">Val. E.</th>
                    <th className="px-3 py-2.5 text-right">Qté S.</th>
                    <th className="px-3 py-2.5 text-right">Val. S.</th>
                    <th className="px-3 py-2.5 text-right">Stock Qté</th>
                    <th className="px-3 py-2.5 text-right">Stock Val.</th>
                    {methode === "CUMP" && <th className="px-3 py-2.5 text-right">Coût unitaire moyen pondéré</th>}
                  </tr>
                </thead>
                <tbody>
                  {tableau.length === 0 && (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground text-sm">Aucun mouvement. Cliquez sur &ldquo;Nouveau mouvement&rdquo;.</td></tr>
                  )}
                  {tableau.map((r) => (
                    <tr key={r.id} className="border-b border-border/30 hover:bg-secondary/20">
                      <td className="px-4 py-2.5 text-muted-foreground text-xs">{r.date}</td>
                      <td className="px-4 py-2.5">{r.libelle}</td>
                      <td className="px-3 py-2.5 text-right text-cyan-700">{r.entreeQte > 0 ? r.entreeQte : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-cyan-700 font-mono text-xs">{r.entreeQte > 0 ? formatCurrency(r.entreeQte * r.entreePrix) : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-rose-600">{r.sortieQte > 0 ? r.sortieQte : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-rose-600 font-mono text-xs">{r.sortieQte > 0 ? formatCurrency(r.sortieQte * r.sortiePrix) : "—"}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{r.stockQte}</td>
                      <td className="px-3 py-2.5 text-right font-semibold font-mono text-xs">{formatCurrency(r.stockVal)}</td>
                      {methode === "CUMP" && <td className="px-3 py-2.5 text-right font-mono text-xs text-indigo-600">{r.cump > 0 ? formatCurrency(r.cump) : "—"}</td>}
                    </tr>
                  ))}
                </tbody>
                {tableau.length > 0 && (
                  <tfoot className="bg-muted/30 border-t border-border font-bold text-xs">
                    <tr>
                      <td colSpan={2} className="px-4 py-2.5">Total / Stock final</td>
                      <td className="px-3 py-2.5 text-right text-cyan-700">{tableau.reduce((s, l) => s + l.entreeQte, 0)}</td>
                      <td className="px-3 py-2.5 text-right text-cyan-700 font-mono">{formatCurrency(totalEntrees)}</td>
                      <td className="px-3 py-2.5 text-right text-rose-600">{tableau.reduce((s, l) => s + l.sortieQte, 0)}</td>
                      <td className="px-3 py-2.5 text-right text-rose-600 font-mono">{formatCurrency(totalSorties)}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-700">{stockFinalQte}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 font-mono">{formatCurrency(stockFinalVal)}</td>
                      {methode === "CUMP" && <td />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "Coût de production" && (
        <FicheCout
          titre={`Coût de production — ${selectedProduit.produitLibelle}`}
          total={selectedProduit.coutProduction}
          totalLabel="Coût de production total"
          lignes={[
            { label: "Matières (coût d'achat)", val: selectedProduit.coutAchat },
            { label: "Main-d'œuvre directe", val: selectedProduit.coutMainOeuvre },
            {
              label: selectedProduit.coutMainOeuvre === undefined
                ? "Frais d'atelier (à calculer une fois la main-d'œuvre saisie)"
                : "Frais d'atelier",
              val: moins(selectedProduit.coutProduction, selectedProduit.coutAchat, selectedProduit.coutMainOeuvre),
            },
          ]}
        />
      )}

      {tab === "Coût de revient" && (
        <div className="space-y-4">
          <FicheCout
            titre={`Coût de revient — ${selectedProduit.produitLibelle}`}
            total={selectedProduit.coutRevient}
            totalLabel="Coût de revient total"
            lignes={[
              { label: "Coût de production", val: selectedProduit.coutProduction },
              {
                label: "Coûts hors production (distribution, administration)",
                val: selectedProduit.coutRevient - selectedProduit.coutProduction,
              },
            ]}
          />
          {resultat === undefined ? (
            <p className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              Saisissez le chiffre d&apos;affaires du produit pour connaître son résultat.
            </p>
          ) : (
            <div className={`p-4 border rounded-xl flex items-center justify-between ${resultat >= 0 ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
              <div>
                <span className="text-sm font-medium">Résultat analytique du produit</span>
                <p className="text-xs mt-0.5">
                  Chiffre d&apos;affaires ({formatCurrency(selectedProduit.chiffreAffaires ?? 0)}) − coût de revient
                </p>
              </div>
              <span className="text-lg font-bold">{formatCurrency(resultat)}</span>
            </div>
          )}
        </div>
      )}

      {showModal && (
        <FloatingModal
          title="Nouveau mouvement de stock"
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex gap-3 px-6 py-4">
              <button onClick={() => setShowModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50">Annuler</button>
              <button onClick={ajouterMouvement} disabled={!form.date || !form.libelle || form.quantite <= 0 || sortieTropGrande || (form.type === "ENTREE" && form.prixUnitaire <= 0)}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                Ajouter
              </button>
            </div>
          }
        >
          <div className="p-6 space-y-4">
            <p className="text-xs text-muted-foreground">Produit : <strong className="text-foreground">{selectedProduit.produitLibelle}</strong> · Méthode : <strong>{methode}</strong></p>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1 block">Date *</label>
                <input type="date" className="w-full border border-border rounded-xl px-3 py-2 bg-input text-sm" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1 block">Libellé *</label>
                <input type="text" placeholder="Ex: Achat matières..." className="w-full border border-border rounded-xl px-3 py-2 bg-input text-sm" value={form.libelle} onChange={(e) => setForm((f) => ({ ...f, libelle: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1 block">Type *</label>
                <select className="w-full border border-border rounded-xl px-3 py-2 bg-input text-sm" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as "ENTREE" | "SORTIE" }))}>
                  <option value="ENTREE">Entrée</option>
                  <option value="SORTIE">Sortie</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1 block">Quantité *</label>
                <input type="number" min={1} className="w-full border border-border rounded-xl px-3 py-2 bg-input text-sm" value={form.quantite || ""} onChange={(e) => setForm((f) => ({ ...f, quantite: Number(e.target.value) }))} />
              </div>
              {form.type === "ENTREE" && (
                <div className="col-span-2">
                  <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1 block">Prix unitaire *</label>
                  <input type="number" min={0} className="w-full border border-border rounded-xl px-3 py-2 bg-input text-sm" value={form.prixUnitaire || ""} onChange={(e) => setForm((f) => ({ ...f, prixUnitaire: Number(e.target.value) }))} />
                </div>
              )}
              {form.type === "SORTIE" && (
                <div className="col-span-2"><p className="text-xs text-muted-foreground italic">Le prix de sortie est calculé automatiquement selon la méthode {methode}.</p>
                  {sortieTropGrande && <p role="alert" className="mt-1 text-xs font-medium text-rose-600">Stock disponible à cette date : {disponible}.</p>}
                </div>
              )}
            </div>
          </div>
        </FloatingModal>
      )}
        </>
      )}
    </div>
  );
}

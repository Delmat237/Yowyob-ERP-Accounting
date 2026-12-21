"use client";

import { useState } from "react";
import type { CoutProduit, MethodeStock } from "@/lib/analytique/types";
import { FloatingModal } from "@/components/ui/floating-modal";

interface CoutProduitFormProps {
  initial?: CoutProduit;
  periodeId: string;
  periodeLibelle?: string;
  onClose: () => void;
  onSave: (data: CoutProduit) => Promise<unknown>;
}

type ChampMontant =
  | "coutAchat"
  | "coutMainOeuvre"
  | "coutProduction"
  | "coutRevient"
  | "chiffreAffaires"
  | "chargesVariables"
  | "chargesFixesSpecifiques"
  | "quantitePrevue"
  | "quantiteReelle";

const GROUPES: { titre: string; aide?: string; champs: { cle: ChampMontant; label: string; requis?: boolean }[] }[] = [
  {
    titre: "Coûts de la période (FCFA)",
    aide: "Chaque coût comprend le précédent : production = achat + main-d'œuvre + frais d'atelier.",
    champs: [
      { cle: "coutAchat", label: "Coût d'achat des matières", requis: true },
      { cle: "coutMainOeuvre", label: "Main-d'œuvre directe" },
      { cle: "coutProduction", label: "Coût de production", requis: true },
      { cle: "coutRevient", label: "Coût de revient", requis: true },
    ],
  },
  {
    titre: "Ventes et charges, pour les marges et le résultat (FCFA)",
    champs: [
      { cle: "chiffreAffaires", label: "Chiffre d'affaires" },
      { cle: "chargesVariables", label: "Charges variables" },
      { cle: "chargesFixesSpecifiques", label: "Charges fixes propres au produit" },
    ],
  },
  {
    titre: "Quantités, pour comparer au coût standard",
    champs: [
      { cle: "quantitePrevue", label: "Quantité prévue" },
      { cle: "quantiteReelle", label: "Quantité réelle" },
    ],
  },
];

const fieldClass = "mt-1 w-full text-sm border border-border rounded-xl px-3 py-2 bg-input";

/** Ce qui empêche d'enregistrer, en clair. */
function verifier(v: Partial<Record<ChampMontant, number>>): string | null {
  const { coutAchat: achat, coutMainOeuvre: mod = 0, coutProduction: production, coutRevient: revient } = v;
  if (achat === undefined || production === undefined || revient === undefined) return null;
  if (production < achat + mod) {
    return "Le coût de production doit être au moins égal aux matières plus la main-d'œuvre.";
  }
  if (revient < production) return "Le coût de revient doit être au moins égal au coût de production.";
  if ((v.chargesVariables ?? 0) + (v.chargesFixesSpecifiques ?? 0) > revient) {
    return "Les charges variables et fixes propres au produit dépassent son coût de revient.";
  }
  return null;
}

export function CoutProduitForm({ initial, periodeId, periodeLibelle, onClose, onSave }: CoutProduitFormProps) {
  const [produitCode, setProduitCode] = useState(initial?.produitCode ?? "");
  const [produitLibelle, setProduitLibelle] = useState(initial?.produitLibelle ?? "");
  const [methodeStock, setMethodeStock] = useState<MethodeStock>(initial?.methodeStock ?? "CUMP");
  const [montants, setMontants] = useState<Partial<Record<ChampMontant, number>>>(() =>
    Object.fromEntries(
      GROUPES.flatMap((g) => g.champs)
        .map(({ cle }) => [cle, initial?.[cle]] as const)
        .filter(([, valeur]) => valeur !== undefined),
    ),
  );
  const [saving, setSaving] = useState(false);

  const probleme = verifier(montants);
  const requisPresents = montants.coutAchat !== undefined && montants.coutProduction !== undefined && montants.coutRevient !== undefined;
  const valid = !!produitCode.trim() && !!produitLibelle.trim() && !!periodeId && requisPresents && !probleme;

  const enregistrer = () => {
    setSaving(true);
    onSave({
      ...montants,
      id: initial?.id ?? `cp-${Date.now()}`,
      produitCode: produitCode.trim(),
      produitLibelle: produitLibelle.trim(),
      methodeStock,
      periodeId: initial?.periodeId ?? periodeId,
      coutAchat: montants.coutAchat ?? 0,
      coutProduction: montants.coutProduction ?? 0,
      coutRevient: montants.coutRevient ?? 0,
    })
      .then(onClose)
      .catch(() => setSaving(false));
  };

  return (
    <FloatingModal
      title={initial ? "Modifier le coût du produit" : "Nouveau coût de produit"}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-3 px-6 py-4">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-slate-300 hover:bg-slate-50">
            Annuler
          </button>
          <button
            disabled={!valid || saving}
            onClick={enregistrer}
            className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white hover:bg-blue-700 font-medium disabled:opacity-50"
          >
            Enregistrer
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
        <p className="text-sm text-muted-foreground">
          Montants totaux du produit pour la période{periodeLibelle ? ` ${periodeLibelle}` : ""}. Laissez vide ce que
          vous ne connaissez pas encore.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cp-code" className="text-sm font-medium">Code *</label>
            <input id="cp-code" className={fieldClass} value={produitCode} onChange={(e) => setProduitCode(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cp-libelle" className="text-sm font-medium">Produit *</label>
            <input id="cp-libelle" className={fieldClass} value={produitLibelle} onChange={(e) => setProduitLibelle(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cp-methode" className="text-sm font-medium">Valorisation du stock</label>
            <select
              id="cp-methode"
              className={fieldClass}
              value={methodeStock}
              onChange={(e) => setMethodeStock(e.target.value as MethodeStock)}
            >
              <option value="CUMP">Coût moyen pondéré</option>
              <option value="FIFO">Premier entré, premier sorti</option>
              <option value="LIFO">Dernier entré, premier sorti</option>
            </select>
          </div>
        </div>
        {GROUPES.map((groupe) => (
          <fieldset key={groupe.titre} className="space-y-3">
            <legend className="text-sm font-bold">{groupe.titre}</legend>
            {groupe.aide && <p className="text-xs text-muted-foreground">{groupe.aide}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {groupe.champs.map(({ cle, label, requis }) => (
                <div key={cle}>
                  <label htmlFor={`cp-${cle}`} className="text-sm font-medium">
                    {label}
                    {requis ? " *" : ""}
                  </label>
                  <input
                    id={`cp-${cle}`}
                    type="number"
                    min={0}
                    className={fieldClass}
                    value={montants[cle] ?? ""}
                    onChange={(e) =>
                      setMontants((prev) => ({
                        ...prev,
                        [cle]: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        {probleme && <p role="alert" className="text-sm font-medium text-rose-600">{probleme}</p>}
      </div>
    </FloatingModal>
  );
}

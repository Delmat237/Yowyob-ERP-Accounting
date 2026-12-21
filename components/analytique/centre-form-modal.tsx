"use client";

import { useState } from "react";
import Link from "next/link";
import type { CentreAnalyse, TypeCentre } from "@/lib/analytique/types";
import { ComposeFormShell } from "@/components/analytique/compose-form-shell";
import { useUnitesOeuvreApi } from "@/hooks/use-unites-oeuvre-api";

/** Les deux natures que le serveur distingue : la répartition va des auxiliaires vers les principaux. */
const NATURE_LABELS: Partial<Record<TypeCentre, string>> = {
  CENTRE_PRINCIPAL: "Principal : reçoit les coûts des produits",
  CENTRE_AUXILIAIRE: "Auxiliaire : travaille pour les autres centres",
};

interface CentreAnalytiqueFormProps {
  initial?: Partial<CentreAnalyse>;
  onCancel: () => void;
  onSubmit: (data: Partial<CentreAnalyse>) => void;
}

const fieldClass =
  "mt-1 w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
      {children}
    </h3>
  );
}

export function CentreAnalytiqueForm({ initial, onCancel, onSubmit }: CentreAnalytiqueFormProps) {
  const { unites, loading: loadingUnites } = useUnitesOeuvreApi();
  const [form, setForm] = useState<Partial<CentreAnalyse>>({
    code: "",
    libelle: "",
    nature: "CENTRE_PRINCIPAL",
    uniteOeuvre: "",
    actif: true,
    responsable: "",
    ...initial,
  });

  const uniteInconnue =
    !!form.uniteOeuvre && !loadingUnites && !unites.some((uo) => uo.code === form.uniteOeuvre);

  return (
    <ComposeFormShell
      onCancel={onCancel}
      onSubmit={() => onSubmit(form)}
      submitLabel={initial?.id ? "Enregistrer le centre" : "Créer le centre d'analyse"}
      disabled={!form.libelle?.trim()}
    >
      <div className="space-y-4">
        <SectionTitle>Identification</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="centre-libelle" className="text-sm font-medium text-slate-700">Libellé *</label>
            <input
              id="centre-libelle"
              className={fieldClass}
              value={form.libelle ?? ""}
              onChange={(e) => setForm({ ...form, libelle: e.target.value })}
              placeholder="Ex : Atelier de production"
            />
          </div>
          <div>
            <label htmlFor="centre-code" className="text-sm font-medium text-slate-700">Code</label>
            <input
              id="centre-code"
              className={fieldClass}
              value={form.code ?? ""}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="Créé à partir du libellé"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <SectionTitle>Organisation</SectionTitle>
        <div>
          <label htmlFor="centre-nature" className="text-sm font-medium text-slate-700">Nature *</label>
          <select
            id="centre-nature"
            className={fieldClass}
            value={form.nature ?? "CENTRE_PRINCIPAL"}
            onChange={(e) => setForm({ ...form, nature: e.target.value as TypeCentre })}
          >
            {Object.entries(NATURE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="centre-responsable" className="text-sm font-medium text-slate-700">Responsable</label>
            <input
              id="centre-responsable"
              className={fieldClass}
              value={form.responsable ?? ""}
              onChange={(e) => setForm({ ...form, responsable: e.target.value })}
              placeholder="Nom du responsable"
            />
          </div>
          <div>
            <label htmlFor="centre-budget" className="text-sm font-medium text-slate-700">Budget annuel (FCFA)</label>
            <input
              id="centre-budget"
              type="number"
              min={0}
              className={fieldClass}
              value={form.budgetAlloue ?? ""}
              onChange={(e) =>
                setForm({ ...form, budgetAlloue: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </div>
        </div>
        <div>
          <label htmlFor="centre-unite" className="text-sm font-medium text-slate-700">Unité d&apos;œuvre</label>
          <select
            id="centre-unite"
            className={fieldClass}
            value={form.uniteOeuvre ?? ""}
            onChange={(e) => setForm({ ...form, uniteOeuvre: e.target.value })}
          >
            <option value="">{loadingUnites ? "Chargement…" : "Aucune pour l'instant"}</option>
            {uniteInconnue && <option value={form.uniteOeuvre}>{form.uniteOeuvre}</option>}
            {unites.map((uo) => (
              <option key={uo.id} value={uo.code}>
                {uo.libelle} ({uo.uniteMesure})
              </option>
            ))}
          </select>
          {!loadingUnites && unites.length === 0 && (
            <p className="mt-1 text-xs text-slate-500">
              Vous pourrez la choisir plus tard, après l&apos;avoir créée dans{" "}
              <Link href="/analytique/unites-oeuvre" onClick={onCancel} className="text-blue-700 underline">
                Unités d&apos;œuvre
              </Link>
              .
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="centre-actif"
          checked={form.actif ?? true}
          onChange={(e) => setForm({ ...form, actif: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <label htmlFor="centre-actif" className="text-sm font-medium text-slate-700">
          Ce centre est actif
        </label>
      </div>
    </ComposeFormShell>
  );
}

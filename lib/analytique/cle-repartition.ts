export type TypeCleRepartition = 'FIXE' | 'COUT_UNITAIRE' | 'UNITE_OEUVRE';

export interface LigneCleRepartition {
  centreId: string;
  pourcentage: number;
  uniteOeuvreId?: string;
}

export interface CleRepartitionUi {
  id: string;
  code: string;
  libelle: string;
  type: TypeCleRepartition;
  actif: boolean;
  lignes: LigneCleRepartition[];
}

export const TYPE_CLE_LABELS: Record<TypeCleRepartition, string> = {
  FIXE: 'Répartition fixe (%)',
  COUT_UNITAIRE: 'Coût unitaire',
  UNITE_OEUVRE: "Unité d'œuvre",
};

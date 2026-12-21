import type { MethodeStock } from '@/lib/analytique/types';
import type { MouvementStock } from '@/lib/analytique/methodes-couts-store';

export interface LigneStock {
  id: string;
  date: string;
  libelle: string;
  entreeQte: number;
  entreePrix: number;
  sortieQte: number;
  sortiePrix: number;
  stockQte: number;
  stockVal: number;
  /** Coût moyen d'une unité restant en stock. */
  cump: number;
}

/** Prix total d'une sortie prise dans les couches d'entrées, que la fonction consomme. */
function consommer(couches: { qte: number; prix: number }[], quantite: number, plusAncienne: boolean): number {
  let reste = quantite;
  let valeur = 0;
  while (reste > 0 && couches.length > 0) {
    const couche = plusAncienne ? couches[0] : couches[couches.length - 1];
    const pris = Math.min(reste, couche.qte);
    valeur += pris * couche.prix;
    couche.qte -= pris;
    reste -= pris;
    if (couche.qte === 0) {
      if (plusAncienne) couches.shift();
      else couches.pop();
    }
  }
  return valeur;
}

/** Tableau de stock. Une sortie ne peut pas dépasser le stock : `quantiteDisponible` le vérifie avant. */
export function calculerTableauStock(mouvements: MouvementStock[], methode: MethodeStock): LigneStock[] {
  const couches: { qte: number; prix: number }[] = [];
  let stockQte = 0;
  let stockVal = 0;

  return mouvements.map((m) => {
    const entree = m.type === 'ENTREE';
    let sortiePrix = 0;
    if (entree) {
      couches.push({ qte: m.quantite, prix: m.prixUnitaire });
      stockQte += m.quantite;
      stockVal += m.quantite * m.prixUnitaire;
    } else {
      const valeur =
        methode === 'CUMP'
          ? stockQte > 0
            ? (m.quantite * stockVal) / stockQte
            : 0
          : consommer(couches, m.quantite, methode === 'FIFO');
      sortiePrix = m.quantite > 0 ? valeur / m.quantite : 0;
      stockQte = Math.max(0, stockQte - m.quantite);
      stockVal = Math.max(0, stockVal - valeur);
    }
    return {
      id: m.id,
      date: m.date,
      libelle: m.libelle,
      entreeQte: entree ? m.quantite : 0,
      entreePrix: entree ? m.prixUnitaire : 0,
      sortieQte: entree ? 0 : m.quantite,
      sortiePrix,
      stockQte,
      stockVal,
      cump: stockQte > 0 ? stockVal / stockQte : 0,
    };
  });
}

/** Plus grande sortie possible à cette date sans rendre le stock négatif, ce jour-là ou plus tard. */
export function quantiteDisponible(mouvements: MouvementStock[], date: string): number {
  let stock = 0;
  let minimum = Infinity;
  let avant = 0;
  for (const m of mouvements) {
    stock += m.type === 'ENTREE' ? m.quantite : -m.quantite;
    if (m.date <= date) avant = stock;
    else minimum = Math.min(minimum, stock);
  }
  return Math.max(0, Math.min(avant, minimum));
}

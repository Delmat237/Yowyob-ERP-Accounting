import type { ComposanteCout, CoutProduit, FicheCoutStandard } from '@/lib/analytique/types';

/** Coûts par unité produite. */
export interface ComposanteCoutPreetabli {
  matieres: number;
  mod: number;
  fap: number;
}

export interface EcartCoutPreetabli {
  id: string;
  produitCode: string;
  produitLibelle: string;
  /** Ce qu'il reste à saisir pour pouvoir comparer. Vide = analyse possible. */
  manquants: string[];
  qtePreetablie: number;
  qteReelle: number;
  coutPreetabli: ComposanteCoutPreetabli;
  coutReel: ComposanteCoutPreetabli;
}

const AUCUN: ComposanteCoutPreetabli = { matieres: 0, mod: 0, fap: 0 };

/** Coût standard d'une unité : quantité standard × coût unitaire de chaque ligne de la fiche. */
function coutStandardUnitaire(fiche: FicheCoutStandard): ComposanteCoutPreetabli {
  const total = (composante: ComposanteCout) =>
    fiche.lignes
      .filter((l) => l.composante === composante)
      .reduce((s, l) => s + l.quantiteStandard * l.coutUnitaireStandard, 0);
  return { matieres: total('MATIERES'), mod: total('MOD'), fap: total('CHARGES_INDIRECTES') };
}

function champsManquants(produit: CoutProduit | undefined): string[] {
  if (!produit) return ['le coût réel du produit sur cette période'];
  const manquants: string[] = [];
  if (!produit.quantitePrevue) manquants.push('la quantité prévue');
  if (!produit.quantiteReelle) manquants.push('la quantité réelle');
  if (produit.coutMainOeuvre === undefined) manquants.push("le coût de main-d'œuvre");
  return manquants;
}

/**
 * Rapproche chaque fiche standard du coût réel saisi pour le même produit. Les frais d'atelier réels
 * sont ce qui reste du coût de production après les matières et la main-d'œuvre.
 */
export function buildEcartsFromApiData(
  fiches: FicheCoutStandard[],
  produits: CoutProduit[],
): EcartCoutPreetabli[] {
  return fiches.map((fiche) => {
    const produit = produits.find((p) => p.produitCode === fiche.produitCode);
    const manquants = champsManquants(produit);
    const base = {
      id: fiche.id,
      produitCode: fiche.produitCode,
      produitLibelle: fiche.produitLibelle,
      manquants,
      coutPreetabli: coutStandardUnitaire(fiche),
    };
    if (!produit || manquants.length > 0) {
      return { ...base, qtePreetablie: 0, qteReelle: 0, coutReel: AUCUN };
    }

    const qteReelle = produit.quantiteReelle!;
    const mainOeuvre = produit.coutMainOeuvre!;
    return {
      ...base,
      qtePreetablie: produit.quantitePrevue!,
      qteReelle,
      coutReel: {
        matieres: produit.coutAchat / qteReelle,
        mod: mainOeuvre / qteReelle,
        fap: (produit.coutProduction - produit.coutAchat - mainOeuvre) / qteReelle,
      },
    };
  });
}

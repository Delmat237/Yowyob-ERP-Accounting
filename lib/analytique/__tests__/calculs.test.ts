import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BudgetDto } from "@/src/lib2/models/BudgetDto";
import type { EcritureAnalytique } from "@/lib/analytique/ecriture-analytique";
import type { CentreAnalyse, ChargeVentilee, CoutProduit, FicheCoutStandard } from "@/lib/analytique/types";
import type { MouvementStock } from "@/lib/analytique/methodes-couts-store";
import {
  aggregateMontantsParCentreEcritures,
  computeConsommeEnveloppe,
  findEnveloppeBudget,
} from "@/lib/analytique/analytique-aggregations";
import { sommeLignesConcordance, verifierConcordance } from "@/lib/analytique/concordance-calculs";
import {
  buildProduitDirectCostingData,
  computeImputationRow,
  computeResultatProduits,
  computeTotauxDirectCosting,
} from "@/lib/analytique/couts-calculs";
import { buildEcartsFromApiData } from "@/lib/analytique/couts-pretablis-calculs";
import { prochainNumeroPiece } from "@/lib/analytique/ecriture-analytique";
import {
  clesVersPrincipaux,
  repartitionPrimaire,
  repartitionSecondaire,
  totauxParCentre,
} from "@/lib/analytique/repartition-calculs";
import { calculerTableauStock, quantiteDisponible } from "@/lib/analytique/stock-calculs";

const produit = (p: Partial<CoutProduit>) =>
  ({ id: "p", produitCode: "P", produitLibelle: "P", periodeId: "jan", coutRevient: 0, ...p }) as CoutProduit;
const ecriture = (e: Partial<EcritureAnalytique>) =>
  ({ statut: "VALIDEE", exerciceAnalytiqueId: "jan", montant: 0, lignes: [], ...e }) as EcritureAnalytique;
const centre = (id: string, nature = "CENTRE_PRINCIPAL") =>
  ({ id, libelle: id, nature, actif: true }) as CentreAnalyse;

describe("coûts partiels", () => {
  it("calcule la marge, les charges communes et le résultat", () => {
    const totaux = computeTotauxDirectCosting(buildProduitDirectCostingData([
      produit({ chiffreAffaires: 1000, chargesVariables: 400, chargesFixesSpecifiques: 100, coutRevient: 700 }),
      produit({ chiffreAffaires: 500, chargesVariables: 200, chargesFixesSpecifiques: 50, coutRevient: 300 }),
    ]));
    assert.deepEqual(totaux, { CA: 1500, CV: 600, CFspec: 150, MCV: 900, CFcommunes: 250, resultat: 500 });
  });

  it("n'invente rien quand un chiffre d'affaires manque", () => {
    const totaux = computeTotauxDirectCosting(buildProduitDirectCostingData([
      produit({ chiffreAffaires: 1000, chargesVariables: 400, coutRevient: 700 }),
      produit({ chargesVariables: 200, coutRevient: 300 }),
    ]));
    assert.equal(totaux.CA, undefined);
    assert.equal(totaux.resultat, undefined);
    assert.equal(totaux.CV, 600);
  });
});

describe("concordance", () => {
  it("ne retient que les produits de la période", () => {
    const produits = [
      produit({ chiffreAffaires: 1000, coutRevient: 700 }),
      produit({ chiffreAffaires: 900, coutRevient: 100, periodeId: "fev" }),
    ];
    assert.equal(computeResultatProduits(produits, "jan"), 300);
    assert.equal(computeResultatProduits(produits, "mars"), undefined);
  });

  it("n'annonce jamais une concordance sans résultat par produit", () => {
    assert.deepEqual(verifierConcordance(300, undefined), { ecartVerif: undefined, concordanceOk: false });
    assert.equal(verifierConcordance(300, 300).concordanceOk, true);
    assert.equal(verifierConcordance(300, 250).ecartVerif, 50);
  });

  it("applique le signe des différences", () => {
    const ligne = (signe: "+" | "-", montant: number) => ({ signe, montant }) as never;
    assert.equal(sommeLignesConcordance([ligne("+", 100), ligne("-", 30)]), 70);
  });
});

describe("imputation rationnelle", () => {
  it("impute selon l'activité réelle, y compris nulle", () => {
    const base = { centreId: "a", centre: "a", unite: "h", chFixes: 1000 };
    assert.equal(computeImputationRow({ ...base, actNormale: 100, actReelle: 80 }).diff, 200);
    assert.equal(computeImputationRow({ ...base, actNormale: 100, actReelle: 0 }).cfImputees, 0);
    assert.equal(computeImputationRow({ ...base, actNormale: 100 }).coeff, undefined);
  });
});

describe("coûts préétablis", () => {
  const fiche = {
    id: "f", produitCode: "P", produitLibelle: "P",
    lignes: [
      { composante: "MATIERES", quantiteStandard: 2, coutUnitaireStandard: 50 },
      { composante: "MOD", quantiteStandard: 1, coutUnitaireStandard: 30 },
    ],
  } as FicheCoutStandard;

  it("ramène les coûts réels à l'unité produite", () => {
    const [ecart] = buildEcartsFromApiData([fiche], [produit({
      quantitePrevue: 10, quantiteReelle: 20, coutAchat: 2200, coutMainOeuvre: 600, coutProduction: 3000,
    })]);
    assert.deepEqual(ecart.manquants, []);
    assert.deepEqual(ecart.coutPreetabli, { matieres: 100, mod: 30, fap: 0 });
    assert.deepEqual(ecart.coutReel, { matieres: 110, mod: 30, fap: 10 });
  });

  it("dit ce qui manque au lieu de comparer avec zéro", () => {
    assert.equal(buildEcartsFromApiData([fiche], [])[0].manquants.length, 1);
    assert.equal(buildEcartsFromApiData([fiche], [produit({ quantiteReelle: 5 })])[0].manquants.length, 2);
  });
});

describe("centres et répartition", () => {
  it("un virement entre centres ne change pas le total", () => {
    const montants = aggregateMontantsParCentreEcritures([ecriture({
      montant: 100,
      lignes: [{ centreId: "a", montant: -100 }, { centreId: "b", montant: 100 }] as never,
    })], "jan");
    assert.deepEqual(montants, { a: -100, b: 100 });
  });

  it("vide l'auxiliaire vers les principaux et conserve le total", () => {
    const centres = [centre("entretien", "CENTRE_AUXILIAIRE"), centre("atelier"), centre("vente")];
    const charges = [{
      compteCG: "605", periodeId: "jan", incorporable: true, montantTotal: 1000,
      ventilations: [{ centreId: "entretien", pourcentage: 40 }, { centreId: "atelier", pourcentage: 60 }],
    }] as ChargeVentilee[];
    const primaire = totauxParCentre(repartitionPrimaire(charges, [], "jan", (n) => n, (n) => n));
    assert.deepEqual(primaire, { entretien: 400, atelier: 600 });

    const cle = (id: string, lignes: { centreId: string; pourcentage: number }[]) =>
      ({ id, code: id, libelle: id, type: "FIXE" as const, actif: true, lignes });
    const bonne = cle("ok", [{ centreId: "atelier", pourcentage: 75 }, { centreId: "vente", pourcentage: 25 }]);
    const incomplete = cle("90", [{ centreId: "atelier", pourcentage: 90 }]);
    const versAuxiliaire = cle("aux", [{ centreId: "entretien", pourcentage: 100 }]);
    assert.deepEqual(clesVersPrincipaux([bonne, incomplete, versAuxiliaire], centres), [bonne]);

    const [transfert] = repartitionSecondaire(primaire, centres, [bonne], { entretien: "ok" });
    assert.deepEqual(transfert.parCentre, { atelier: 300, vente: 100 });
  });
});

describe("budget", () => {
  const budget = (b: Partial<BudgetDto>) => ({ axeIds: ["a"], exerciceId: "2026", montantAlloue: 500, ...b }) as BudgetDto;
  const portee = { centreId: "a", periodeId: "jan", exerciceId: "2026", compteCG: "606100" };

  it("préfère la période à l'exercice et ignore les budgets clôturés", () => {
    const annuel = budget({ id: "an" });
    const mensuel = budget({ id: "mois", periodeId: "jan" });
    assert.equal(findEnveloppeBudget([annuel, mensuel], portee)?.budget.id, "mois");
    assert.equal(findEnveloppeBudget([budget({ statut: "CLOTURE" } as never)], portee), undefined);
    assert.equal(findEnveloppeBudget([annuel], { ...portee, centreId: "autre" }), undefined);
  });

  it("ne confond pas un compte 60 avec un compte 64", () => {
    const b = budget({ noCompte: "600000" } as never);
    assert.equal(findEnveloppeBudget([b], portee)?.limiteeAuCompte, true);
    assert.equal(findEnveloppeBudget([b], { ...portee, compteCG: "641000" }), undefined);
  });

  it("ne compte que les écritures validées du centre", () => {
    const lignes = [{ centreId: "a", montant: 70 }, { centreId: "b", montant: 30 }] as never;
    const ecritures = [ecriture({ lignes }), ecriture({ lignes, statut: "BROUILLON" })];
    assert.equal(computeConsommeEnveloppe(ecritures, { centreIds: ["a"], periodeIds: ["jan"] }), 70);
  });
});

describe("stock", () => {
  const m = (type: "ENTREE" | "SORTIE", date: string, quantite: number, prixUnitaire = 0): MouvementStock =>
    ({ id: date, date, libelle: "", type, quantite, prixUnitaire });
  const mouvements = [m("ENTREE", "01", 10, 100), m("ENTREE", "02", 10, 200), m("SORTIE", "03", 15)];
  const valeur = (methode: "CUMP" | "FIFO" | "LIFO") => calculerTableauStock(mouvements, methode).at(-1)!.stockVal;

  it("valorise selon la méthode choisie", () => {
    assert.equal(valeur("CUMP"), 750);
    assert.equal(valeur("FIFO"), 1000);
    assert.equal(valeur("LIFO"), 500);
  });

  it("refuse une sortie qui viderait le stock d'une sortie plus tardive", () => {
    assert.equal(quantiteDisponible(mouvements, "02"), 5);
    assert.equal(quantiteDisponible(mouvements, "00"), 0);
  });
});

describe("numéro de pièce", () => {
  it("suit le plus grand numéro de l'année", () => {
    assert.equal(prochainNumeroPiece([], 2026), "ECRIT-ANALYTIQUE-2026-0001");
    assert.equal(
      prochainNumeroPiece(["CA-2026-0007", "ECRIT-ANALYTIQUE-2026-0003", "CA-2025-0099"], 2026),
      "ECRIT-ANALYTIQUE-2026-0008",
    );
  });
});

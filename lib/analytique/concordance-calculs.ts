import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import type {
  ChargeVentilee,
  CoutProduit,
  LigneConcordance,
  PeriodeAnalytique,
  PeriodeCG,
} from '@/lib/analytique/types';
import { resolvePeriodeCG } from '@/lib/analytique/periodes-alignees';
import { computeResultatProduits } from '@/lib/analytique/couts-calculs';

export interface ConcordanceResult {
  periodeCG: PeriodeCG | null;
  resultCG: number;
  totalChargesCG: number;
  totalProduitsCG: number;
  totalNonInc: number;
  totalIncorporable: number;
  totalAnalytiqueEcritures: number;
  sommeDiff: number;
  resultCA: number;
  /** Somme des résultats par produit (CA − coût de revient). `undefined` si un CA n'est pas saisi. */
  resultatAnalytiqueProduits?: number;
  /** `undefined` tant que le résultat par produit est inconnu : rien à comparer. */
  ecartVerif?: number;
  concordanceOk: boolean;
}

export function buildLignesAutoFromCharges(
  charges: ChargeVentilee[],
  periodeId: string,
): LigneConcordance[] {
  const nonInc = charges.filter((c) => c.periodeId === periodeId && !c.incorporable);
  if (nonInc.length === 0) return [];

  const total = nonInc.reduce((s, c) => s + c.montantTotal, 0);
  return [
    {
      id: `auto-non-inc-${periodeId}`,
      type: 'CHARGE_NON_INC',
      label: 'Charges non incorporables (auto)',
      description: nonInc.map((c) => `${c.compteCG} — ${c.libelle}`).join(' · '),
      signe: '+',
      montant: total,
      chargeVentileeId: nonInc[0]?.id,
    },
  ];
}

export function mergeLignesConcordance(
  manuelles: LigneConcordance[],
  auto: LigneConcordance[],
): LigneConcordance[] {
  const autoChargeIds = new Set(
    auto.map((l) => l.chargeVentileeId).filter(Boolean) as string[],
  );
  const filtered = manuelles.filter(
    (l) => !l.chargeVentileeId || !autoChargeIds.has(l.chargeVentileeId),
  );
  const manualNonIncTotal = filtered
    .filter((l) => l.type === 'CHARGE_NON_INC')
    .reduce((s, l) => s + l.montant, 0);
  const autoNonInc = auto.filter((l) => l.type === 'CHARGE_NON_INC');
  const mergedAuto = manualNonIncTotal > 0 ? auto.filter((l) => l.type !== 'CHARGE_NON_INC') : auto;
  return [...filtered, ...mergedAuto];
}

export function sommeLignesConcordance(lignes: LigneConcordance[]): number {
  return lignes.reduce((s, l) => (l.signe === '+' ? s + l.montant : s - l.montant), 0);
}

/** Le résultat reconstitué depuis la CG doit égaler la somme des résultats par produit. */
export function verifierConcordance(
  resultCA: number,
  resultatProduits: number | undefined,
): Pick<ConcordanceResult, 'ecartVerif' | 'concordanceOk'> {
  if (resultatProduits === undefined) return { ecartVerif: undefined, concordanceOk: false };
  const ecartVerif = resultCA - resultatProduits;
  return { ecartVerif, concordanceOk: Math.abs(ecartVerif) < 1 };
}

export function computeConcordance(params: {
  periode: PeriodeAnalytique | undefined;
  periodesCG: PeriodeCG[];
  charges: ChargeVentilee[];
  ecritures: EcritureAnalytique[];
  produits: CoutProduit[];
  lignes: LigneConcordance[];
  periodeId: string;
}): ConcordanceResult {
  const periodeCG = params.periode
    ? resolvePeriodeCG(params.periode, params.periodesCG)
    : null;

  const resultCG = periodeCG?.resultatNet ?? 0;
  const totalChargesCG = periodeCG?.totalChargesCG ?? 0;
  const totalProduitsCG = periodeCG?.totalProduitsCG ?? 0;

  const chargesPeriode = params.charges.filter((c) => c.periodeId === params.periodeId);
  const totalNonInc = chargesPeriode
    .filter((c) => !c.incorporable)
    .reduce((s, c) => s + c.montantTotal, 0);
  const totalIncorporable = chargesPeriode
    .filter((c) => c.incorporable)
    .reduce((s, c) => s + c.montantTotal, 0);

  const totalAnalytiqueEcritures = params.ecritures
    .filter((e) => e.statut === 'VALIDEE' && e.exerciceAnalytiqueId === params.periodeId)
    .reduce((s, e) => s + e.montant, 0);

  const resultatAnalytiqueProduits = computeResultatProduits(params.produits, params.periodeId);
  const sommeDiff = sommeLignesConcordance(params.lignes);
  const resultCA = resultCG + sommeDiff;

  return {
    periodeCG,
    resultCG,
    totalChargesCG,
    totalProduitsCG,
    totalNonInc,
    totalIncorporable,
    totalAnalytiqueEcritures,
    sommeDiff,
    resultCA,
    resultatAnalytiqueProduits,
    ...verifierConcordance(resultCA, resultatAnalytiqueProduits),
  };
}

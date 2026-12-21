import { verifierConcordance, type ConcordanceResult } from '@/lib/analytique/concordance-calculs';
import type { ConcordanceCalculDto } from '@/src/lib2/models/ConcordanceCalculDto';

/**
 * Totaux de comptabilité générale et retraitements calculés par le serveur ; seul le résultat par
 * produit vient des coûts affichés à l'écran.
 */
export function mergeConcordanceApiWithLocal(
  local: ConcordanceResult,
  api: ConcordanceCalculDto | null,
): ConcordanceResult {
  if (!api) return local;

  const resultCG = Number(api.resultCG ?? 0);
  const sommeDiff = Number(api.sommeDiff ?? local.sommeDiff);
  const resultCA = resultCG + sommeDiff;

  return {
    periodeCG: local.periodeCG,
    resultCG,
    totalChargesCG: Number(api.totalChargesCG ?? 0),
    totalProduitsCG: Number(api.totalProduitsCG ?? 0),
    totalNonInc: Number(api.totalNonInc ?? local.totalNonInc),
    totalIncorporable: Number(api.totalIncorporable ?? local.totalIncorporable),
    totalAnalytiqueEcritures: Number(
      api.totalAnalytiqueEcritures ?? local.totalAnalytiqueEcritures,
    ),
    sommeDiff,
    resultCA,
    resultatAnalytiqueProduits: local.resultatAnalytiqueProduits,
    ...verifierConcordance(resultCA, local.resultatAnalytiqueProduits),
  };
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isConcordancePeriodeApiReady(periodeId: string): boolean {
  return UUID_PATTERN.test(periodeId);
}

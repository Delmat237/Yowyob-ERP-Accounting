"use client";

import { unwrapApiData } from "@/lib/analytique/analytique-api";
import type { AxeAnalytique, TypeAxe } from "@/lib/analytique/types";
import { CA_CACHE_KEYS } from "@/lib/offline/cache-keys";
import { useServerList } from "@/hooks/use-server-list";
import { AccountingAnalyticsService } from "@/src/lib2/services/AccountingAnalyticsService";
import type { AxeAnalytiqueDto } from "@/src/lib2/models/AxeAnalytiqueDto";

function mapDtoToAxe(dto: AxeAnalytiqueDto): AxeAnalytique {
  return {
    id: dto.id ?? "",
    code: dto.code ?? "",
    libelle: dto.libelle ?? dto.code ?? "",
    type: (dto.type as TypeAxe) ?? "PRINCIPAL",
    actif: dto.actif ?? true,
  };
}

/** Axes analytiques actifs de l'organisation. La liste est vide tant qu'aucun axe n'est créé. */
export function useAxesAnalytiques() {
  const { items, loading, error, usingCache, reload } = useServerList<AxeAnalytique>({
    cacheKey: `${CA_CACHE_KEYS.AXES}.actifs`,
    fetchList: async () =>
      unwrapApiData(
        await AccountingAnalyticsService.getAllAxes(),
        "Impossible de charger les axes analytiques.",
      )
        .map(mapDtoToAxe)
        .filter((a) => a.id && a.actif),
    sort: (a, b) => a.libelle.localeCompare(b.libelle, "fr"),
    labels: { loadFailure: "Impossible de charger les axes analytiques." },
  });

  return { axes: items, loading, error, usingCache, reload };
}

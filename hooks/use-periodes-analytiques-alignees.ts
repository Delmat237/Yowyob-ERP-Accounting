"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAutoRefresh, type AutoRefreshOptions } from "@/hooks/use-auto-refresh";
import {
  AccountingFiscalYearsService,
  AccountingPeriodsService,
} from "@/src/lib2";
import { AccountingPeriodesAnalytiquesService } from "@/src/lib2/services/AccountingPeriodesAnalytiquesService";
import type { PeriodeComptableDto } from "@/src/lib2/models/PeriodeComptableDto";
import type { ExerciceComptableDto } from "@/src/lib2/models/ExerciceComptableDto";
import type { PeriodeAnalytiqueDto } from "@/src/lib2/models/PeriodeAnalytiqueDto";
import type { PeriodeAnalytique, StatutPeriode, PeriodeCG, ExerciceCG } from "@/lib/analytique/types";
import {
  deriveStatutPeriodeAnalytique,
  libellePeriodeFromCode,
  mapExerciceComptableToCG,
  mapPeriodeCGToAnalytique,
} from "@/lib/analytique/periodes-alignees";
import {
  mapPeriodeCGToDto,
  mapPeriodeDtoToStatutOverrides,
  mapStatutUiToApi,
} from "@/lib/analytique/analytique-mappers";
import { unwrapApiData } from "@/lib/analytique/analytique-api";
import { CA_CACHE_KEYS, CG_CACHE_KEYS } from "@/lib/offline/cache-keys";
import { loadServerList } from "@/lib/offline/load-server-list";
import { getPeriodeComptableCourante } from "@/lib/accounting/periode-utilisateur";
import { useOnPeriodesChanged } from "@/hooks/use-on-periodes-changed";

type UsePeriodesAnalytiquesAligneesResult = {
  periodes: PeriodeAnalytique[];
  periodesVisibles: PeriodeAnalytique[];
  periodeCourante: PeriodeAnalytique | null;
  periodesCG: PeriodeCG[];
  exercices: ExerciceComptableDto[];
  loading: boolean;
  error: string | null;
  usingCache: boolean;
  cacheTimestamp?: string;
  reload: (options?: AutoRefreshOptions) => Promise<void>;
  enregistrerStatut: (periodeId: string, statut: StatutPeriode) => Promise<void>;
  synchroniserClotures: () => Promise<void>;
};

function mapDtoToPeriodeCG(p: PeriodeComptableDto): PeriodeCG {
  return {
    id: p.id ?? p.code,
    code: p.code,
    libelle: libellePeriodeFromCode(p.code),
    dateDebut: p.dateDebut,
    dateFin: p.dateFin,
    cloturee: p.cloturee,
    exerciceCGId: p.exercice_id ?? "",
    resultatNet: 0,
    totalChargesCG: 0,
    totalProduitsCG: 0,
  };
}

function applyStatutOverrides(
  periodes: PeriodeAnalytique[],
  overrides: Record<string, StatutPeriode>,
): PeriodeAnalytique[] {
  return periodes.map((p) => {
    const statut = overrides[p.id];
    // Le serveur ne connaît que « ouverte » et « clôturée » ; « en cours » se déduit des dates.
    if (statut === "OUVERT" && p.statut === "EN_COURS") return p;
    return statut ? { ...p, statut } : p;
  });
}

/**
 * Périodes analytiques alignées 1:1 sur les périodes comptables (API CG).
 * L'exercice analytique est l'exercice comptable (exercice_id).
 */
export function usePeriodesAnalytiquesAlignees(): UsePeriodesAnalytiquesAligneesResult {
  const [periodesCG, setPeriodesCG] = useState<PeriodeCG[]>([]);
  const [exercices, setExercices] = useState<ExerciceComptableDto[]>([]);
  const [statutOverrides, setStatutOverrides] = useState<Record<string, StatutPeriode>>({});
  const [periodesApi, setPeriodesApi] = useState<PeriodeAnalytiqueDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingCache, setUsingCache] = useState(false);
  const [cacheTimestamp, setCacheTimestamp] = useState<string | undefined>();

  const load = useCallback(async (options?: AutoRefreshOptions) => {
    if (!options?.silent) {
      setLoading(true);
    }
    setError(null);
    setUsingCache(false);
    setCacheTimestamp(undefined);

    try {
      const [periodesResult, exercicesResult, analytiquesResult] = await Promise.all([
        loadServerList({
          cacheKey: CG_CACHE_KEYS.PERIODES,
          fetcher: () => AccountingPeriodsService.getAllPeriodeComptables(),
          emptyValue: [] as PeriodeComptableDto[],
          failureMessage: "Impossible de charger les périodes comptables.",
        }),
        loadServerList({
          cacheKey: CG_CACHE_KEYS.EXERCICES,
          fetcher: () => AccountingFiscalYearsService.getAllExercices(),
          emptyValue: [] as ExerciceComptableDto[],
          failureMessage: "Impossible de charger les exercices comptables.",
        }),
        loadServerList({
          cacheKey: CA_CACHE_KEYS.PERIODES,
          fetcher: async () =>
            unwrapApiData(
              await AccountingPeriodesAnalytiquesService.getAllPeriodes(),
              "Impossible de charger le statut analytique des périodes.",
            ),
          emptyValue: [] as PeriodeAnalytiqueDto[],
          failureMessage: "Impossible de charger le statut analytique des périodes.",
        }),
      ]);

      const periodesList = [...periodesResult.data].sort((a, b) =>
        a.code.localeCompare(b.code, undefined, { numeric: true }),
      );
      const notice = periodesResult.notice ?? exercicesResult.notice ?? analytiquesResult.notice;

      setUsingCache(periodesResult.fromCache || exercicesResult.fromCache);
      setCacheTimestamp(periodesResult.cachedAt ?? exercicesResult.cachedAt);
      setPeriodesCG(periodesList.map(mapDtoToPeriodeCG));
      setExercices(exercicesResult.data);
      setPeriodesApi(analytiquesResult.data);
      setStatutOverrides(mapPeriodeDtoToStatutOverrides(analytiquesResult.data));
      setError(
        notice ??
          (periodesList.length === 0
            ? "Aucune période comptable. Créez un exercice et ses périodes en comptabilité générale."
            : null),
      );
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(load, [load]);

  useOnPeriodesChanged((event) => {
    const sorted = [...event.periodes].sort((a, b) =>
      a.code.localeCompare(b.code, undefined, { numeric: true }),
    );
    setPeriodesCG(sorted.map(mapDtoToPeriodeCG));
    setStatutOverrides((prev) => {
      const next = { ...prev };
      for (const p of sorted) {
        const id = p.id ?? p.code;
        if (p.cloturee) {
          next[id] = "CLOTURE";
        } else if (next[id] === "CLOTURE") {
          delete next[id];
        }
      }
      return next;
    });
  });

  const periodesBase = useMemo(
    () => periodesCG.map((cg) => mapPeriodeCGToAnalytique(cg)),
    [periodesCG],
  );

  const periodes = useMemo(
    () => applyStatutOverrides(periodesBase, statutOverrides),
    [periodesBase, statutOverrides],
  );

  const periodesVisibles = useMemo(() => {
    const cgCourante = getPeriodeComptableCourante(periodesCG);
    if (!cgCourante) return [];
    const cgId = cgCourante.id ?? cgCourante.code;
    const alignee = periodes.find((p) => p.id === cgId || p.periodeCGId === cgId);
    return alignee ? [alignee] : [];
  }, [periodes, periodesCG]);

  const periodeCourante = periodesVisibles[0] ?? null;

  /** Enregistre le statut analytique d'une période. L'écran ne change qu'une fois le serveur d'accord. */
  const enregistrerStatut = useCallback(
    async (periodeId: string, statut: StatutPeriode) => {
      const cg = periodesCG.find((p) => p.id === periodeId);
      if (!cg) throw new Error("Période comptable introuvable.");
      const existing = periodesApi.find((p) => p.id === periodeId);
      const payload = {
        ...(existing ?? mapPeriodeCGToDto(cg, statut)),
        statut: mapStatutUiToApi(statut),
      };
      await AccountingPeriodesAnalytiquesService.updatePeriode(periodeId, payload);
      setStatutOverrides((prev) => ({ ...prev, [periodeId]: statut }));
    },
    [periodesApi, periodesCG],
  );

  /** Clôture en analytique les périodes déjà clôturées en comptabilité générale. */
  const synchroniserClotures = useCallback(async () => {
    const aCloturer = periodesCG.filter(
      (cg) => cg.id && cg.cloturee && statutOverrides[cg.id] !== "CLOTURE",
    );
    for (const cg of aCloturer) {
      await enregistrerStatut(cg.id, "CLOTURE");
    }
    await load({ silent: true });
  }, [enregistrerStatut, load, periodesCG, statutOverrides]);

  return {
    periodes,
    periodesVisibles,
    periodeCourante,
    periodesCG,
    exercices,
    loading,
    error,
    usingCache,
    cacheTimestamp,
    reload: load,
    enregistrerStatut,
    synchroniserClotures,
  };
}

export { mapExerciceComptableToCG, deriveStatutPeriodeAnalytique };

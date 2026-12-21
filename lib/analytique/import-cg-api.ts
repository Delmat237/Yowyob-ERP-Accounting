import { unwrapApiData } from '@/lib/analytique/analytique-api';
import { mapEcritureDtoToUi } from '@/lib/analytique/analytique-mappers';
import type { EcritureAnalytique } from '@/lib/analytique/ecriture-analytique';
import { AccountingEcrituresAnalytiquesService } from '@/src/lib2/services/AccountingEcrituresAnalytiquesService';
import type { ImportCgRequestDto } from '@/src/lib2/models/ImportCgRequestDto';

export type ImportCgUiResult = {
  created: EcritureAnalytique[];
  ignored: number;
  errors: string[];
};

/** Importe les charges de la comptabilité générale. Lève l'erreur du serveur en cas d'échec. */
export async function importDepuisCG(options?: ImportCgRequestDto): Promise<ImportCgUiResult> {
  const response = await AccountingEcrituresAnalytiquesService.importCg(options);
  const data = unwrapApiData(response, "Impossible d'importer depuis la comptabilité générale.");
  return {
    created: (data.created ?? []).map(mapEcritureDtoToUi),
    ignored: data.ignored ?? 0,
    errors: data.errors ?? [],
  };
}

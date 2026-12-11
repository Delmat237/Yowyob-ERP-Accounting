import fs from 'node:fs/promises';
import path from 'node:path';
import { legalDocuments, type LegalDocumentSlug } from '@/lib/legal-documents';
import { pickRemoteLegalContent } from '@/lib/legal-content';
import { API_BASE_URL, joinApiPath } from '@/lib/api-base';

/**
 * Source des documents légaux.
 *
 * Le kernel est l'unique source de vérité. Chaque plateforme les récupère via son backend :
 * frontend → backend accounting (`/api/legal-documents/{slug}`, qui relaie le kernel et met en
 * cache) → kernel. Conformément à l'architecture online-first + repli du projet, on retombe sur
 * la copie locale `public/legal/*.txt` si le backend/kernel est injoignable (ou hors ligne).
 */

/**
 * Ce module s'exécute côté serveur (rendu SSR), où une URL relative comme `/api` ne peut pas être
 * appelée. On y lit donc `API_INTERNAL_URL` : variable NON publique, lue à l'exécution (pas figée
 * au build), qui pointe le backend sur le réseau Docker (ex. http://accounting-backend:8081).
 * À défaut, une base publique absolue convient ; sinon on sert directement la copie locale.
 */
function serverApiBase(): string | null {
  const internal = process.env.API_INTERNAL_URL?.trim();
  if (internal) return internal;
  return /^https?:\/\//i.test(API_BASE_URL) ? API_BASE_URL : null;
}

// Le backend met déjà en cache côté serveur ; on ajoute une revalidation Next pour éviter un appel
// à chaque rendu SSR.
const REVALIDATE_SECONDS = 600;

async function fetchRemoteContent(slug: LegalDocumentSlug): Promise<string | null> {
  const base = serverApiBase();
  if (!base) return null;
  try {
    const response = await fetch(joinApiPath(base, `/api/legal-documents/${slug}`), {
      headers: { Accept: 'application/json' },
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    return pickRemoteLegalContent(await response.json());
  } catch {
    // Backend/kernel injoignable → repli local.
    return null;
  }
}

async function readLocalContent(fileName: string): Promise<string> {
  const filePath = path.join(process.cwd(), 'public', 'legal', fileName);
  return fs.readFile(filePath, 'utf8');
}

export async function getLegalDocumentContent(slug: LegalDocumentSlug): Promise<string> {
  const remote = await fetchRemoteContent(slug);
  if (remote) return remote;
  return readLocalContent(legalDocuments[slug].textFile);
}

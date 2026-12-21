/**
 * Message à montrer à l'utilisateur : celui du serveur s'il en donne un (règle métier, droits…),
 * sinon le texte de repli de l'écran.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const body = (error as { body?: unknown }).body;
    if (body && typeof body === 'object') {
      const message = (body as { message?: unknown }).message;
      if (typeof message === 'string' && message.trim()) return message;
    }
    // Une erreur HTTP sans message serveur ne porte qu'un libellé technique (« Bad Request »).
    if ('status' in error) return fallback;
    if (error instanceof Error && error.message.trim()) return error.message;
  }
  return fallback;
}

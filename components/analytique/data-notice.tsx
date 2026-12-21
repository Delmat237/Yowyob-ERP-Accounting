import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

/** Bandeau disant pourquoi l'écran ne montre pas les données à jour du serveur. */
export function DataNotice({ message, children }: { message?: string | null; children?: ReactNode }) {
    if (!message && !children) return null;
    return (
        <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
                {message}
                {children}
            </div>
        </div>
    );
}

import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/analytique/api-error";

/** Pour `.catch()` : montre l'erreur du serveur, ou le texte donné s'il n'en fournit pas. */
export function reportFailure(fallback: string): (error: unknown) => void {
    return (error) => {
        toast.error(apiErrorMessage(error, fallback));
    };
}

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
    PENDING_SSO_TTL_MS,
    buildAuthorizeUrl,
    callbackUrlFor,
    checkCallback,
    buildAccountingSpaces,
    grantAuthorities,
    explainNoAccess,
    groupAccountingOrganizations,
    isValidPkceValue,
    pkceChallenge,
    randomUrlSafe,
    toAccountingAgencies,
    unwrapKernelData,
    type AccountingSpace,
    type KernelWorkspace,
    type PendingSsoRequest,
    type RoleGrant,
} from "../sso-core.ts";
import { extractAccountingRole, homePathForRole } from "../accounting-role.ts";

const CONFIG = { authorizationEndpoint: "https://auth.yowyob.com/authorize", clientId: "accounting-backend" };

describe("PKCE", () => {
    it("produit un vérificateur conforme à la RFC 7636 (43 caractères URL-safe)", () => {
        const verifier = randomUrlSafe(32);
        assert.equal(verifier.length, 43);
        assert.ok(isValidPkceValue(verifier));
        assert.notEqual(randomUrlSafe(32), verifier);
    });

    it("calcule le défi S256 comme le Kernel : BASE64URL(SHA256(verifier)) sans bourrage", async () => {
        // Vecteur de la RFC 7636, annexe B.
        const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        assert.equal(await pkceChallenge(verifier), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        const other = randomUrlSafe();
        const expected = createHash("sha256").update(other).digest("base64url");
        assert.equal(await pkceChallenge(other), expected);
    });
});

describe("redirection vers le portail", () => {
    it("construit l'URL attendue par la page /authorize de YowAuth", () => {
        const url = new URL(buildAuthorizeUrl({
            config: CONFIG,
            redirectUri: callbackUrlFor("https://accounting.yowyob.com/"),
            state: "etat",
            codeChallenge: "defi",
            prompt: "create",
        }));
        assert.equal(url.origin + url.pathname, "https://auth.yowyob.com/authorize");
        assert.equal(url.searchParams.get("client_id"), "accounting-backend");
        assert.equal(url.searchParams.get("redirect_uri"), "https://accounting.yowyob.com/auth/callback");
        assert.equal(url.searchParams.get("response_type"), "code");
        assert.equal(url.searchParams.get("state"), "etat");
        assert.equal(url.searchParams.get("code_challenge"), "defi");
        assert.equal(url.searchParams.get("code_challenge_method"), "S256");
        assert.equal(url.searchParams.get("prompt"), "create");
    });

    it("n'ajoute pas prompt quand la session YowAuth peut être réutilisée", () => {
        const url = new URL(buildAuthorizeUrl({
            config: CONFIG, redirectUri: "http://localhost:3000/auth/callback", state: "s", codeChallenge: "c",
        }));
        assert.equal(url.searchParams.has("prompt"), false);
    });
});

describe("retour du portail", () => {
    const pending: PendingSsoRequest = {
        state: "etat-attendu",
        codeVerifier: "v".repeat(43),
        redirectUri: "https://accounting.yowyob.com/auth/callback",
        createdAt: 1_000_000,
    };
    const now = pending.createdAt + 5_000;

    it("accepte un code accompagné du bon state", () => {
        const check = checkCallback({ code: "le-code", state: "etat-attendu", error: null }, pending, now);
        assert.equal(check.ok, true);
        if (check.ok) assert.equal(check.code, "le-code");
    });

    it("refuse un state différent (connexion forcée par un tiers)", () => {
        assert.equal(checkCallback({ code: "c", state: "autre", error: null }, pending, now).ok, false);
        assert.equal(checkCallback({ code: "c", state: null, error: null }, pending, now).ok, false);
    });

    it("refuse sans demande en cours, après expiration, sans code ou en cas d'erreur", () => {
        assert.equal(checkCallback({ code: "c", state: "etat-attendu", error: null }, null, now).ok, false);
        assert.equal(checkCallback(
            { code: "c", state: "etat-attendu", error: null }, pending, pending.createdAt + PENDING_SSO_TTL_MS + 1,
        ).ok, false);
        assert.equal(checkCallback({ code: null, state: "etat-attendu", error: null }, pending, now).ok, false);
        assert.equal(checkCallback({ code: null, state: "etat-attendu", error: "access_denied" }, pending, now).ok, false);
    });
});

const isAccounting = (grant: RoleGrant) => extractAccountingRole(grantAuthorities(grant)) !== null;
const ORG = { tenantId: "t1", organizationId: "o1", organizationName: "Ndam Distribution", accessGranted: true };
const spaceLabel = (s: AccountingSpace) =>
    s.level === "ORGANIZATION" ? "récapitulatif" : `${s.agency.name}:${extractAccountingRole(grantAuthorities(s.grant))}`;

describe("organisations et espaces ACCOUNTING", () => {
    it("écarte les organisations non abonnées et trie par nom", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, organizationId: "o2", organizationName: "Zeta SA", scopeType: "ORGANIZATION", roleCode: "AIDE_COMPTABLE" },
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "COMPTABLE" },
            { ...ORG, organizationId: "o3", organizationName: "Non abonnée", roleCode: "COMPTABLE",
                accessGranted: false, accessDeniedReason: "Cette organisation n'a pas souscrit au service demandé." },
        ], isAccounting);
        assert.deepEqual(organizations.map((o) => o.organizationId), ["o1", "o2"]);
    });

    it("Jean, membre sans rôle comptable : aucune organisation, mais on sait pourquoi", () => {
        const result = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "SALES_AGENT", permissions: ["sales:read"] },
        ], isAccounting);
        assert.equal(result.organizations.length, 0);
        assert.deepEqual(result.withoutAccountingRole, ["Ndam Distribution"]);
    });

    it("un rôle de tenant seul n'ouvre rien, et on le dit", () => {
        const result = groupAccountingOrganizations([
            { tenantId: "t1", organizationId: null, scopeType: "TENANT", roleCode: "OWNER", accessGranted: true },
        ], isAccounting);
        assert.equal(result.organizations.length, 0);
        assert.deepEqual(result.tenantRoleCodes, ["OWNER"]);
        assert.deepEqual(explainNoAccess(result), { kind: "tenant-only", roleCodes: ["OWNER"] });
    });

    it("organisation refusée par le Kernel : on donne sa raison", () => {
        const result = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "OWNER", accessGranted: false,
                accessDeniedReason: "Cette organisation n'a pas souscrit au service demandé." },
            { tenantId: "t1", scopeType: "TENANT", roleCode: "OWNER", accessGranted: true },
        ], isAccounting);
        assert.deepEqual(explainNoAccess(result), { kind: "no-access", organizations: [
            { name: "Ndam Distribution", reason: "Cette organisation n'a pas souscrit au service demandé." },
        ] });
    });

    it("une organisation accessible n'est pas listée comme refusée", () => {
        const result = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "COMPTABLE" },
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "OWNER", accessGranted: false },
        ], isAccounting);
        assert.deepEqual(result.deniedOrganizations, []);
        assert.equal(result.organizations.length, 1);
    });

    it("sans aucun rôle : aucune organisation", () => {
        assert.deepEqual(explainNoAccess(groupAccountingOrganizations([], isAccounting)), { kind: "no-organization" });
    });

    it("Paul, rôle d'organisation seulement : le récapitulatif, aucune agence", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "RESPONSABLE_COMPTABLE" },
        ], isAccounting);
        const spaces = buildAccountingSpaces(organizations[0], null);
        assert.deepEqual(spaces.map(spaceLabel), ["récapitulatif"]);
    });

    it("Awa, rôles d'agence seulement : ses agences, chacune avec son propre rôle", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, scopeType: "AGENCY", agencyId: "a-yde", agencyName: "Yaoundé", roleCode: "AIDE_COMPTABLE" },
            { ...ORG, scopeType: "AGENCY", agencyId: "a-dla", agencyName: "Douala", roleCode: "COMPTABLE" },
        ], isAccounting);
        assert.equal(organizations[0].organizationGrant, null);
        const spaces = buildAccountingSpaces(organizations[0], null);
        assert.deepEqual(spaces.map(spaceLabel), ["Douala:COMPTABLE", "Yaoundé:AIDE_COMPTABLE"]);
    });

    it("Marie, les deux : récapitulatif en responsable, Douala en comptable, sans mélange", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "RESPONSABLE_COMPTABLE" },
            { ...ORG, scopeType: "AGENCY", agencyId: "a-dla", agencyName: "Douala", roleCode: "COMPTABLE" },
        ], isAccounting);
        const spaces = buildAccountingSpaces(organizations[0], null);
        assert.deepEqual(spaces.map(spaceLabel), ["récapitulatif", "Douala:COMPTABLE"]);
        assert.deepEqual(spaces[0].grant.roleCodes, ["RESPONSABLE_COMPTABLE"]);
    });

    it("un rôle non comptable sur une agence ne l'ouvre pas", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, scopeType: "ORGANIZATION", roleCode: "RESPONSABLE_COMPTABLE" },
            { ...ORG, scopeType: "AGENCY", agencyId: "a-dla", agencyName: "Douala", roleCode: "CASHIER" },
        ], isAccounting);
        assert.deepEqual(organizations[0].agencyGrants, []);
    });

    it("ignore un rôle d'agence sans identifiant d'agence (réponse actuelle du Kernel)", () => {
        const kernelToday: KernelWorkspace = {
            tenantId: "t1", organizationId: "a-dla", scopeType: "AGENCY", roleCode: "COMPTABLE", accessGranted: true,
        };
        assert.equal(groupAccountingOrganizations([kernelToday], isAccounting).organizations.length, 0);
    });

    it("complète les agences avec la liste du Kernel et écarte les agences fermées", () => {
        const { organizations } = groupAccountingOrganizations([
            { ...ORG, scopeType: "AGENCY", agencyId: "a-dla", roleCode: "COMPTABLE" },
            { ...ORG, scopeType: "AGENCY", agencyId: "a-old", roleCode: "COMPTABLE" },
        ], isAccounting);
        const agencies = toAccountingAgencies([
            { id: "a-dla", shortName: "Douala Akwa", city: "Douala", isHeadquarter: true },
            { id: "a-old", name: "Ancienne", active: false },
        ]);
        const spaces = buildAccountingSpaces(organizations[0], agencies);
        assert.deepEqual(spaces.map(spaceLabel), ["Douala Akwa:COMPTABLE"]);
    });

    it("lit l'enveloppe { data } des réponses du Kernel", () => {
        assert.deepEqual(unwrapKernelData({ success: true, data: [1, 2] }), [1, 2]);
        assert.equal(unwrapKernelData({ success: true, data: null }), null);
    });
});

describe("agences", () => {
    it("écarte les agences inactives ou supprimées et place le siège en premier", () => {
        const agencies = toAccountingAgencies([
            { id: "a1", name: "Bonabéri", active: true },
            { id: "a2", shortName: "Siège Akwa", name: "Agence Akwa", isHeadquarter: true },
            { id: "a3", name: "Fermée", active: false },
            { id: "a4", name: "Supprimée", deletedAt: "2026-01-01T00:00:00Z" },
            { id: null, name: "Sans id" },
        ]);
        assert.deepEqual(agencies.map((a) => a.agencyId), ["a2", "a1"]);
        assert.equal(agencies[0].name, "Siège Akwa");
    });
});

describe("rôle comptable et page d'arrivée", () => {
    it("traduit les codes de rôle du Kernel", () => {
        assert.equal(extractAccountingRole(["ROLE_RESPONSABLE_COMPTABLE#ORGANIZATION:o1"]), "RESPONSABLE_COMPTABLE");
        assert.equal(extractAccountingRole(["COMPTABLE", "accounting:read"]), "COMPTABLE");
        assert.equal(extractAccountingRole(["AIDE_COMPTABLE", "COMPTABLE"]), "COMPTABLE");
        assert.equal(extractAccountingRole(["AIDE_COMPTABLE"]), "AIDE_COMPTABLE");
        assert.equal(extractAccountingRole(["accounting:read"]), null);
        assert.equal(extractAccountingRole([]), null);
    });

    it("le propriétaire n'a accès qu'avec un rôle comptable, et seuls les trois codes comptent", () => {
        assert.equal(extractAccountingRole(["OWNER"]), null);
        assert.equal(extractAccountingRole(["ROLE_ORGANIZATION_ADMIN#TENANT"]), null);
        assert.equal(extractAccountingRole(["ADMIN"]), null);
        assert.equal(extractAccountingRole(["OWNER", "COMPTABLE"]), "COMPTABLE");
        assert.equal(extractAccountingRole(["ACCOUNTANT"]), null);
        assert.equal(extractAccountingRole(["ACCOUNTING_RESPONSABLE"]), null);
    });

    it("envoie chaque rôle sur sa page", () => {
        assert.equal(homePathForRole("RESPONSABLE_COMPTABLE"), "/accounting/dashboard");
        assert.equal(homePathForRole("COMPTABLE"), "/accounting/entries");
        assert.equal(homePathForRole("AIDE_COMPTABLE"), "/accounting/semi-auto-entries");
    });
});

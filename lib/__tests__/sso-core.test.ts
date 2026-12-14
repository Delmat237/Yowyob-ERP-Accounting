import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
    PENDING_SSO_TTL_MS,
    buildAuthorizeUrl,
    callbackUrlFor,
    checkCallback,
    groupAccountingOrganizations,
    isValidPkceValue,
    pkceChallenge,
    randomUrlSafe,
    toAccountingAgencies,
    unwrapKernelData,
    type PendingSsoRequest,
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

describe("organisations ACCOUNTING", () => {
    it("ne garde que les accès accordés et regroupe les rôles par organisation", () => {
        const orgs = groupAccountingOrganizations([
            { tenantId: "t1", organizationId: "o2", organizationName: "Zeta SA", roleCode: "AIDE_COMPTABLE",
                permissions: ["accounting:read"], accessGranted: true },
            { tenantId: "t1", organizationId: "o1", organizationName: "Alpha SARL", roleCode: "ACCOUNTANT",
                permissions: ["accounting:read", "accounting:write"], accessGranted: true },
            { tenantId: "t1", organizationId: "o1", organizationName: "Alpha SARL", roleCode: "AUDITOR",
                permissions: ["accounting:read"], accessGranted: true },
            { tenantId: "t1", organizationId: "o3", organizationName: "Non abonnée", roleCode: "COMPTABLE",
                accessGranted: false, accessDeniedReason: "ORGANIZATION_NOT_SUBSCRIBED" },
        ]);
        assert.deepEqual(orgs.map((o) => o.organizationId), ["o1", "o2"]);
        assert.deepEqual(orgs[0].roleCodes, ["ACCOUNTANT", "AUDITOR"]);
        assert.deepEqual(orgs[0].permissions, ["accounting:read", "accounting:write"]);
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
        assert.equal(extractAccountingRole(["ORGANIZATION_ADMIN"]), "RESPONSABLE_COMPTABLE");
        assert.equal(extractAccountingRole(["ROLE_OWNER#TENANT"]), "RESPONSABLE_COMPTABLE");
        assert.equal(extractAccountingRole(["ACCOUNTANT", "accounting:read"]), "COMPTABLE");
        assert.equal(extractAccountingRole(["AIDE_COMPTABLE", "COMPTABLE"]), "COMPTABLE");
        assert.equal(extractAccountingRole(["AIDE_COMPTABLE"]), "AIDE_COMPTABLE");
        assert.equal(extractAccountingRole(["accounting:read"]), null);
        assert.equal(extractAccountingRole([]), null);
    });

    it("envoie chaque rôle sur sa page", () => {
        assert.equal(homePathForRole("RESPONSABLE_COMPTABLE"), "/accounting/dashboard");
        assert.equal(homePathForRole("COMPTABLE"), "/accounting/entries");
        assert.equal(homePathForRole("AIDE_COMPTABLE"), "/accounting/semi-auto-entries");
    });
});

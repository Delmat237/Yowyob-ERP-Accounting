import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apiRootOf, joinApiPath } from "../api-base.ts";

describe("joinApiPath", () => {
    it("ne double pas /api quand l'endpoint le porte déjà", () => {
        assert.equal(joinApiPath("/api", "/api/accounting/journals"), "/api/accounting/journals");
        assert.equal(joinApiPath("/api", "/api/kernel"), "/api/kernel");
        assert.equal(joinApiPath("/api/", "api/legal-documents/cgu"), "/api/legal-documents/cgu");
    });

    it("préfixe par la base un endpoint sans /api", () => {
        assert.equal(joinApiPath("/api", "/auth/login"), "/api/auth/login");
        assert.equal(joinApiPath("/api", "/apis/x"), "/api/apis/x");
    });

    it("accepte une base absolue, avec ou sans /api final", () => {
        assert.equal(
            joinApiPath("https://accounting.yowyob.com/api", "/api/accounting/x"),
            "https://accounting.yowyob.com/api/accounting/x",
        );
        assert.equal(
            joinApiPath("http://accounting-backend:8081", "/api/legal-documents/cgu"),
            "http://accounting-backend:8081/api/legal-documents/cgu",
        );
    });
});

describe("apiRootOf", () => {
    it("retire le /api final de la base", () => {
        assert.equal(apiRootOf("/api"), "");
        assert.equal(apiRootOf("https://h/api/"), "https://h");
        assert.equal(apiRootOf("https://h"), "https://h");
    });
});

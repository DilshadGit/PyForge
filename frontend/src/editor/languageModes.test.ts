import { describe, expect, it } from "vitest";
import { languageForPath } from "./CodeEditor";

describe("languageForPath v1.9.0 modes", () => {
  it("returns non-empty extensions for SQL, Dockerfile, Shell, and INI/Conf files", () => {
    for (const file of [
      "schema.sql",
      "migrations/001_init.SQL",
      "Dockerfile",
      "docker/Dockerfile.prod",
      "app.dockerfile",
      "Containerfile",
      "scripts/deploy.sh",
      ".env",
      ".env.production",
      "alembic.ini",
      "setup.cfg",
      "nginx.conf",
    ]) {
      const ext = languageForPath(file);
      expect(Array.isArray(ext) && ext.length === 0).toBe(false);
    }
  });
});

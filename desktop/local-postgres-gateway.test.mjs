import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { createAuthenticatedPGliteServer } from "./local-postgres-gateway.mjs";

const { Client } = pg;

describe("authenticated local PGlite gateway", () => {
  it("rejects a wrong password and serves queries only after authentication", async () => {
    const database = await PGlite.create();
    const password = "per-process-random-test-secret";
    const server = createAuthenticatedPGliteServer(database, password);
    try {
      await database.exec(
        "create table public.gateway_probe (value text); insert into public.gateway_probe values ('private');",
      );
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      const port = server.address().port;
      const connect = (candidatePassword) =>
        new Client({
          host: "127.0.0.1",
          port,
          database: "postgres",
          user: "authenticator",
          password: candidatePassword,
          connectionTimeoutMillis: 1500,
        });
      const attacker = connect("wrong-password");
      await expect(attacker.connect()).rejects.toThrow();
      await attacker.end().catch(() => undefined);

      const allowed = connect(password);
      await allowed.connect();
      const result = await allowed.query(
        "select value from public.gateway_probe",
      );
      expect(result.rows).toEqual([{ value: "private" }]);
      await allowed.end();
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await database.close();
    }
  }, 20000);
});

import { describe, expect, it } from "vitest";
import { mergeSavedConfig } from "./config.mjs";

describe("desktop saved database credentials", () => {
  const saved = {
    mode: "supabase",
    supabaseUrl: "https://old-project.supabase.co",
    anonKey: "public-old-key",
    serviceRoleKey: "private-old-key",
  };

  it("keeps saved credentials only for the same Supabase origin", () => {
    expect(
      mergeSavedConfig(
        { mode: "supabase", supabaseUrl: "https://old-project.supabase.co/" },
        saved,
      ),
    ).toMatchObject({
      supabaseUrl: "https://old-project.supabase.co/",
      serviceRoleKey: "private-old-key",
    });
  });

  it("requires fresh credentials when the destination changes", () => {
    expect(
      mergeSavedConfig(
        { mode: "supabase", supabaseUrl: "https://attacker.example" },
        saved,
      ),
    ).toMatchObject({
      supabaseUrl: "https://attacker.example",
      anonKey: "",
      serviceRoleKey: "",
    });
  });
});

export {};

declare global {
  interface Window {
    erpDesktop?: {
      getState(): Promise<DesktopState>;
      testDatabase(
        config: DesktopDatabaseConfig,
        accessToken?: string,
      ): Promise<DesktopConnectionTest>;
      saveDatabase(
        config: DesktopDatabaseConfig,
        initialize: boolean,
        accessToken: string | undefined,
        recovery: boolean,
      ): Promise<{ ok: boolean; initialAdminPassword?: string }>;
      saveAssistantKey(
        apiKey: string,
        accessToken: string,
      ): Promise<{ ok: boolean; configured: boolean }>;
      checkForUpdates(): Promise<unknown>;
      printPage(silent?: boolean): Promise<{ ok: boolean; message?: string }>;
      onUpdateState(listener: (state: DesktopUpdateState) => void): () => void;
    };
  }
}

export type DesktopDatabaseMode = "local" | "postgres" | "supabase";

export interface DesktopDatabaseConfig {
  mode: DesktopDatabaseMode;
  connectionString?: string;
  supabaseUrl?: string;
  anonKey?: string;
  serviceRoleKey?: string;
}

export interface DesktopConnectionTest {
  ok: boolean;
  status: "ready" | "empty" | "incompatible";
  message: string;
  migrations?: string[];
  migrationNote?: string;
}

export interface DesktopUpdateState {
  status:
    | "idle"
    | "checking"
    | "current"
    | "available"
    | "downloading"
    | "installing"
    | "error"
    | "development";
  currentVersion?: string;
  availableVersion?: string;
  percent?: number;
  message?: string;
}

export interface DesktopState {
  appVersion: string;
  mode: DesktopDatabaseMode;
  status: "starting" | "ready" | "empty" | "error";
  message: string;
  configured: boolean;
  connectionLabel: string;
  databaseCacheIdentity: string;
  assistantKeyConfigured: boolean;
  update: DesktopUpdateState;
}

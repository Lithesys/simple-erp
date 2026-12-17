/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require("electron");

const listeners = new Set();
ipcRenderer.on("desktop:update-state", (_event, state) => {
  for (const listener of listeners) listener(state);
});

contextBridge.exposeInMainWorld("erpDesktop", {
  getState: () => ipcRenderer.invoke("desktop:get-state"),
  testDatabase: (config) => ipcRenderer.invoke("desktop:test-database", config),
  saveDatabase: (config, initialize, accessToken, recovery) =>
    ipcRenderer.invoke("desktop:save-database", config, initialize, accessToken, recovery),
  saveAssistantKey: (apiKey, accessToken) => ipcRenderer.invoke("desktop:save-assistant-key", apiKey, accessToken),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-updates"),
  printPage: (silent) => ipcRenderer.invoke("desktop:print-page", silent),
  onUpdateState: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
});

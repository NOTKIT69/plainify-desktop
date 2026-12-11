const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("plainify", {
  getStatus: () => ipcRenderer.invoke("plainify:get-status"),
  setEnabled: value => ipcRenderer.invoke("plainify:set-enabled", value),
  cleanNow: () => ipcRenderer.invoke("plainify:clean-now"),
  onStatus: callback => {
    ipcRenderer.on("plainify:status", (_event, data) => callback(data));
  }
});
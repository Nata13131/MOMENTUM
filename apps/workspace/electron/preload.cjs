const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('momentumDesktop', {
  openWhatsApp(accountId, accountLabel) {
    return ipcRenderer.invoke('whatsapp:open-session', accountId, accountLabel)
  },
  removeWhatsAppAccount(accountId) {
    return ipcRenderer.invoke('whatsapp:remove-session', accountId)
  },
})

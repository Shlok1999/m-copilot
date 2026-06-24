console.log("Preload script loaded successfully.");
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    chatQuery: (manual, question, history) => ipcRenderer.invoke('chat-query', { manual, question, history }),
    listManuals: () => ipcRenderer.invoke('list-manuals'),
    ingestPdf: (filePath) => ipcRenderer.invoke('ingest-pdf', filePath),
    checkOllamaStatus: () => ipcRenderer.invoke('check-ollama-status'),
    selectPdfFile: () => ipcRenderer.invoke('select-pdf-file'),
    onIngestProgress: (callback) => {
        ipcRenderer.on('ingest-progress', (event, data) => callback(data));
    }
});

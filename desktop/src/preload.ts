import { contextBridge, shell } from 'electron';

contextBridge.exposeInMainWorld('omnimonyDesktop', {
  platform: process.platform,
  arch: process.arch,
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
  },
  openExternal: (url: string) => shell.openExternal(url),
});

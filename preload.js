const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback, getArguments = (args) => args) {
  const listener = (_event, ...args) => callback(...getArguments(args));
  ipcRenderer.on(channel, listener);
  let subscribed = true;
  return () => {
    if (!subscribed) return;
    subscribed = false;
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('booBuddy', {
  setMouseEvents: (ignore) => ipcRenderer.send('set-mouse-events', ignore),
  setWhisperActive: (active) => ipcRenderer.send('whisper-active', active),
  setShortcutHelpOpen: (open) => ipcRenderer.send('shortcut-help-open', open),
  beginWindowDrag: () => ipcRenderer.send('begin-window-drag'),
  moveWindowDrag: () => ipcRenderer.send('move-window-drag'),
  endWindowDrag: () => ipcRenderer.send('end-window-drag'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setCharacter: (character) => ipcRenderer.invoke('set-character', character),
  whisper: (text) => ipcRenderer.invoke('whisper', text),
  checkOllama: () => ipcRenderer.invoke('check-ollama'),
  interact: () => ipcRenderer.send('interaction'),
  onSay: (callback) => subscribe('say', callback, ([payload]) => [payload]),
  onMood: (callback) => subscribe('mood', callback, ([mood]) => [mood]),
  onCharacter: (callback) => subscribe('character', callback, ([character]) => [character]),
  onNextCharacterShortcut: (callback) => subscribe('next-character-shortcut', callback),
  onToggleMasksShortcut: (callback) => subscribe('toggle-masks-shortcut', callback),
  onFestivalToggleShortcut: (callback) => subscribe('festival-toggle-shortcut', callback),
  onOnboarding: (callback) => subscribe('onboarding', callback, ([payload]) => [payload]),
  onLonely: (callback) => subscribe('lonely', callback),
  onReturnFromLonely: (callback) => subscribe('return-from-lonely', callback)
});

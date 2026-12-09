const { CHARACTERS } = require('./constants');

function registerIpc({
  ipcMain,
  state,
  setShortcutHelpWindowExpanded,
  beginWindowDrag,
  endWindowDrag,
  saveSettings,
  refreshTrayMenu,
  setMood,
  getAutoMood,
  setTemporaryMood,
  askOllama
}) {
  ipcMain.on('whisper-active', (_event, active) => {
    if (typeof active === 'boolean') state.window.whisperActive = active;
  });
  ipcMain.on('set-mouse-events', (_event, ignore) => {
    if (typeof ignore === 'boolean' && state.window.main && !state.window.main.isDestroyed()) {
      state.window.main.setIgnoreMouseEvents(ignore, ignore ? { forward: true } : undefined);
    }
  });
  ipcMain.on('shortcut-help-open', (event, expanded) => {
    if (event.sender === state.window.main?.webContents && typeof expanded === 'boolean') {
      setShortcutHelpWindowExpanded(expanded);
    }
  });
  ipcMain.on('begin-window-drag', (event) => {
    beginWindowDrag(event);
  });
  ipcMain.on('move-window-drag', (event) => {
    if (event.sender !== state.window.main?.webContents || !state.window.main || state.window.main.isDestroyed()) return;
    if (!state.drag.origin) beginWindowDrag(event);
  });
  ipcMain.on('end-window-drag', endWindowDrag);
  ipcMain.handle('get-settings', () => ({
    model: state.settings.model,
    character: state.settings.character,
    characters: CHARACTERS,
    muted: state.settings.muted,
    quietHours: state.settings.quietHours,
    ghostName: state.settings.ghostName,
    quipFrequency: state.settings.quipFrequency
  }));
  ipcMain.handle('set-character', async (_event, character) => {
    if (!CHARACTERS.some(({ id }) => id === character)) throw new Error('Choose one of Boo-buddy’s ghost friends.');
    state.settings.character = character;
    await saveSettings();
    state.window.main?.webContents.send('character', character);
    refreshTrayMenu();
  });
  ipcMain.handle('whisper', async (_event, text) => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Please enter a message.');
    state.mood.lastInteraction = Date.now();
    setMood(getAutoMood());
    const message = text.trim().slice(0, 500);
    const prompt = `The user whispers to you: "${message}". Reply.`;
    const reply = await askOllama('whisper', prompt, state.mood.current, state.conversationHistory);
    state.conversationHistory = [
      ...state.conversationHistory,
      { role: 'user', content: message },
      { role: 'assistant', content: reply }
    ].slice(-8);
    return reply;
  });
  ipcMain.on('interaction', () => {
    const wasLonely = state.mood.current === 'lonely';
    state.mood.lastInteraction = Date.now();
    state.mood.pokeTimes = [...state.mood.pokeTimes.filter((time) => Date.now() - time < 8000), Date.now()];
    if (state.mood.pokeTimes.length >= 4) setTemporaryMood('spooked');
    else setMood(getAutoMood());
    if (wasLonely) state.window.main?.webContents.send('return-from-lonely');
  });
  ipcMain.handle('check-ollama', async () => {
    try {
      const response = await fetch('http://localhost:11434/api/tags', { signal: AbortSignal.timeout(2000) });
      return { available: response.ok };
    } catch {
      return { available: false };
    }
  });
}

module.exports = { registerIpc };

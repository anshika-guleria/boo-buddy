const { app, BrowserWindow, Tray, Menu, ipcMain, screen, clipboard, globalShortcut, nativeImage } = require('electron');
const { createSettingsStore } = require('./settings');
const { createMoodManager } = require('./mood');
const { createOllamaClient } = require('./ollama');
const { createWindowManager } = require('./windowing');
const { createTimers } = require('./timers');
const { createTrayManager } = require('./tray');
const { registerIpc } = require('./ipc');
const { DEFAULT_SETTINGS } = require('./constants');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const state = {
  settings: { ...DEFAULT_SETTINGS },
  mood: {
    current: 'cheery',
    override: 'auto',
    temporary: null,
    temporaryTimer: undefined,
    lastInteraction: Date.now(),
    pokeTimes: []
  },
  window: {
    main: null,
    tray: null,
    isQuitting: false,
    lastMoveAt: Date.now(),
    whisperActive: false,
    shortcutHelpExpanded: false,
    shortcutHelpOffset: 0,
    positionSaveTimer: undefined
  },
  drag: { origin: null, timer: undefined },
  timers: { quip: undefined, midnight: undefined, midnightDate: undefined, wander: undefined },
  conversationHistory: []
};

const settingsStore = createSettingsStore(app, state);
const mood = createMoodManager(state, () => state.window.main);
const ollama = createOllamaClient(state);
let timers;
let tray;
const windowing = createWindowManager({
  BrowserWindow,
  screen,
  state,
  updateMood: mood.updateMood,
  askOllama: ollama.askOllama,
  saveSettings: settingsStore.saveSettings
});
timers = createTimers({
  state,
  getWindow: windowing.getWindow,
  updateMood: mood.updateMood,
  speak
});
tray = createTrayManager({
  app,
  Tray,
  Menu,
  nativeImage,
  state,
  saveSettings: settingsStore.saveSettings,
  updateMood: mood.updateMood,
  setTemporaryMood: mood.setTemporaryMood,
  speak,
  shareClipboard,
  scheduleQuips: (...args) => timers.scheduleQuips(...args)
});

async function speak(trigger, message) {
  if (!state.window.main || state.window.main.isDestroyed() || state.settings.muted || mood.isQuietNow()) return;
  mood.updateMood();
  try {
    const text = await ollama.askOllama(trigger, message);
    state.window.main?.webContents.send('say', { text, mood: state.mood.current });
  } catch (error) {
    console.warn(`Boo-buddy did not send its ${trigger} message:`, error.message);
    state.window.main?.webContents.send('say', {
      text: 'I cannot reach my local Ollama model right now. Please check that Ollama is running.',
      mood: state.mood.current
    });
  }
}

async function shareClipboard() {
  const text = clipboard.readText().trim().slice(0, 300);
  if (!text) return;
  if (/\b(done|fixed|shipped|passed)\b/i.test(text)) mood.setTemporaryMood('proud');
  await speak('clipboard', `The user chose to show you this text: "${text}". React in one line.`);
}

function start() {
  app.whenReady().then(async () => {
    await settingsStore.loadSettings();
    registerIpc({
      ipcMain,
      state,
      setShortcutHelpWindowExpanded: windowing.setShortcutHelpWindowExpanded,
      beginWindowDrag: windowing.beginWindowDrag,
      endWindowDrag: windowing.endWindowDrag,
      saveSettings: settingsStore.saveSettings,
      refreshTrayMenu: tray.refreshTrayMenu,
      setMood: mood.setMood,
      getAutoMood: mood.getAutoMood,
      setTemporaryMood: mood.setTemporaryMood,
      askOllama: ollama.askOllama
    });
    windowing.createWindow();
    tray.createTray();
    timers.scheduleQuips();
    timers.scheduleMidnight();
    state.timers.wander = setInterval(windowing.wanderWindow, 15 * 1000);
    globalShortcut.register('CommandOrControl+Shift+B', shareClipboard);
    const shortcutActions = [
      ['CommandOrControl+Shift+G', 'next-character-shortcut'],
      ['CommandOrControl+Shift+M', 'toggle-masks-shortcut'],
      ['CommandOrControl+Shift+D', 'festival-toggle-shortcut']
    ];
    for (const [accelerator, channel] of shortcutActions) {
      if (!globalShortcut.register(accelerator, () => state.window.main?.webContents.send(channel))) {
        console.warn(`Could not register the ${accelerator} shortcut; it may already be in use.`);
      }
    }
    app.on('activate', () => { if (!state.window.main) windowing.createWindow(); });
  });

  app.on('before-quit', () => {
    state.window.isQuitting = true;
    clearInterval(state.timers.wander);
    globalShortcut.unregisterAll();
  });
}

start();

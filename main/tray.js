const { CHARACTERS, MODEL_NAMES, MOOD_STYLES } = require('./constants');

function createTrayManager({
  app,
  Tray,
  Menu,
  nativeImage,
  state,
  saveSettings,
  updateMood,
  setTemporaryMood,
  speak,
  shareClipboard,
  scheduleQuips
}) {
  function refreshTrayMenu() {
    const menu = Menu.buildFromTemplate([
      { label: state.settings.muted ? 'Unmute' : 'Mute', click: async () => { state.settings.muted = !state.settings.muted; await saveSettings(); refreshTrayMenu(); } },
      {
        label: 'Pick model',
        submenu: MODEL_NAMES.map((model) => ({
          label: model,
          type: 'radio',
          checked: state.settings.model === model,
          click: async () => { state.settings.model = model; await saveSettings(); refreshTrayMenu(); }
        }))
      },
      {
        label: 'Pick a friend',
        submenu: CHARACTERS.map(({ id, name }) => ({
          label: name,
          type: 'radio',
          checked: state.settings.character === id,
          click: async () => {
            state.settings.character = id;
            await saveSettings();
            state.window.main?.webContents.send('character', id);
            refreshTrayMenu();
          }
        }))
      },
      { label: state.settings.quietHours ? 'Disable quiet hours (10 PM–8 AM)' : 'Enable quiet hours (10 PM–8 AM)', click: async () => { state.settings.quietHours = !state.settings.quietHours; await saveSettings(); refreshTrayMenu(); } },
      {
        label: 'Quip frequency',
        submenu: [4, 6, 8].map((minutes) => ({
          label: `Every ${minutes} minutes`,
          type: 'radio',
          checked: Number(state.settings.quipFrequency) === minutes,
          click: async () => { state.settings.quipFrequency = minutes; await saveSettings(); scheduleQuips(); refreshTrayMenu(); }
        }))
      },
      {
        label: 'Mood override',
        submenu: ['auto', ...Object.keys(MOOD_STYLES)].map((mood) => ({
          label: mood === 'auto' ? 'Automatic' : mood,
          type: 'radio',
          checked: state.mood.override === mood,
          click: () => { state.mood.override = mood; updateMood(); }
        }))
      },
      { label: 'Sleep now', click: async () => {
        setTemporaryMood('sleepy', 10 * 60 * 1000);
        await speak('midnight', 'It is bedtime. Gently nudge the user to rest.');
      } },
      { label: 'Show my clipboard', click: async () => shareClipboard() },
      { type: 'separator' },
      { label: 'Quit', click: () => { state.window.isQuitting = true; app.quit(); } }
    ]);
    state.window.tray.setContextMenu(menu);
  }

  function createTray() {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path fill="#f8f6ff" stroke="#9f88d9" stroke-width="1.5" d="M5 15a11 11 0 0 1 22 0v12c-3-3-5-3-7 0-3-3-5-3-7 0-3-3-5-3-8 0z"/><ellipse fill="#2b2350" cx="12" cy="15" rx="1.5" ry="2.5"/><ellipse fill="#2b2350" cx="20" cy="15" rx="1.5" ry="2.5"/></svg>';
    const icon = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
    state.window.tray = new Tray(icon);
    state.window.tray.setToolTip('Boo-buddy');
    refreshTrayMenu();
  }

  return { createTray, refreshTrayMenu };
}

module.exports = { createTrayManager };

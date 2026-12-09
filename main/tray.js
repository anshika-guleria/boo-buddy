const { CHARACTERS, MODEL_NAMES, MOOD_STYLES } = require('./constants');
const path = require('node:path');

function createTrayManager({
  app,
  Tray,
  Menu,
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
    const icon = path.join(__dirname, 'assets', 'tray-icon.png');
    state.window.tray = new Tray(icon);
    state.window.tray.setToolTip('Boo-buddy');
    state.window.tray.on('click', () => state.window.tray.popUpContextMenu());
    refreshTrayMenu();
  }

  return { createTray, refreshTrayMenu };
}

module.exports = { createTrayManager };

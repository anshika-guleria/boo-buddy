const path = require('node:path');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const { CHARACTERS, DEFAULT_SETTINGS, MODEL_NAMES } = require('./constants');

function createSettingsStore(app, state) {
  const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

  async function loadSettings() {
    try {
      const saved = JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
      state.settings = { ...DEFAULT_SETTINGS, ...saved };
      if (!MODEL_NAMES.includes(state.settings.model)) state.settings.model = DEFAULT_SETTINGS.model;
      if (!CHARACTERS.some(({ id }) => id === state.settings.character)) {
        state.settings.character = DEFAULT_SETTINGS.character;
      }
      if (!Number.isFinite(state.settings.quipFrequency)) {
        state.settings.quipFrequency = DEFAULT_SETTINGS.quipFrequency;
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not load Boo-buddy settings:', error);
    }
  }

  async function saveSettings() {
    await fs.mkdir(app.getPath('userData'), { recursive: true });
    const destination = settingsPath();
    const temporaryPath = `${destination}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryPath, JSON.stringify(state.settings, null, 2), 'utf8');
      await fs.rename(temporaryPath, destination);
    } catch (error) {
      await fs.rm(temporaryPath, { force: true }).catch((cleanupError) => {
        console.error('Could not remove temporary Boo-buddy settings file:', cleanupError);
      });
      throw error;
    }
  }

  return { loadSettings, saveSettings };
}

module.exports = { createSettingsStore };

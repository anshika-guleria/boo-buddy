const path = require('node:path');
const { GHOST_VERTICAL_BOUNDS, SHORTCUT_WINDOW_WIDTH, WANDER_AFTER_MS, WINDOW_SIZE } = require('./constants');

function createWindowManager({ BrowserWindow, screen, state, updateMood, askOllama, saveSettings }) {
  function getWindow() {
    return state.window.main;
  }

  function placeWindow() {
    const [savedX, savedY] = state.settings.position
      && Array.isArray(state.settings.position)
      && state.settings.position.length === 2
      ? state.settings.position
      : [null, null];
    const display = state.settings.position
      ? screen.getDisplayNearestPoint({
        x: savedX + WINDOW_SIZE.width / 2,
        y: savedY + WINDOW_SIZE.height / 2
      })
      : screen.getPrimaryDisplay();
    const { x, y, width, height } = display.workArea;
    const minY = display.bounds.y - GHOST_VERTICAL_BOUNDS.top;
    const maxX = Math.max(x, x + width - WINDOW_SIZE.width);
    const maxY = display.bounds.y + display.bounds.height - GHOST_VERTICAL_BOUNDS.bottom;

    if (state.settings.position && Array.isArray(state.settings.position) && state.settings.position.length === 2) {
      state.window.main.setPosition(
        Math.min(maxX, Math.max(x, savedX)),
        Math.min(maxY, Math.max(minY, savedY))
      );
      return;
    }
    state.window.main.setPosition(
      Math.min(maxX, Math.max(x, x + width - WINDOW_SIZE.width - 20)),
      Math.min(maxY, Math.max(minY, y + height - WINDOW_SIZE.height - 20))
    );
  }

  function wanderWindow() {
    if (!state.window.main || state.window.main.isDestroyed() || state.window.whisperActive || state.drag.origin) return;
    if (Date.now() - state.window.lastMoveAt < WANDER_AFTER_MS) return;

    const [currentX, currentY] = state.window.main.getPosition();
    const bounds = state.window.main.getBounds();
    const windowWidth = bounds.width;
    const cursor = screen.getCursorScreenPoint();
    if (cursor.x >= bounds.x && cursor.x < bounds.x + bounds.width
        && cursor.y >= bounds.y && cursor.y < bounds.y + bounds.height) return;

    const displays = screen.getAllDisplays();
    let destination = null;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const display = displays[Math.floor(Math.random() * displays.length)];
      const area = display.workArea;
      const minY = display.bounds.y - GHOST_VERTICAL_BOUNDS.top;
      const maxX = Math.max(area.x, area.x + area.width - windowWidth);
      const maxY = display.bounds.y + display.bounds.height - GHOST_VERTICAL_BOUNDS.bottom;
      const x = Math.round(area.x + Math.random() * (maxX - area.x));
      const y = Math.round(minY + Math.random() * (maxY - minY));
      if (Math.hypot(x - currentX, y - currentY) >= 180) {
        destination = [x, y];
        break;
      }
    }

    if (!destination) {
      const display = screen.getDisplayNearestPoint({ x: currentX, y: currentY });
      const area = display.workArea;
      const minY = display.bounds.y - GHOST_VERTICAL_BOUNDS.top;
      const maxY = display.bounds.y + display.bounds.height - GHOST_VERTICAL_BOUNDS.bottom;
      destination = [
        currentX < area.x + area.width / 2
          ? Math.max(area.x, area.x + area.width - windowWidth)
          : area.x,
        currentY < area.y + area.height / 2 ? maxY : minY
      ];
    }

    state.window.lastMoveAt = Date.now();
    state.window.main.setPosition(...destination);
  }

  function updateDraggedWindow() {
    if (!state.drag.origin || !state.window.main || state.window.main.isDestroyed()) return;
    const pointer = screen.getCursorScreenPoint();
    const targetX = Math.round(state.drag.origin.windowX + pointer.x - state.drag.origin.pointerX);
    const targetY = Math.round(state.drag.origin.windowY + pointer.y - state.drag.origin.pointerY);
    const windowBounds = state.window.main.getBounds();
    const targetCenter = { x: targetX + windowBounds.width / 2, y: targetY + windowBounds.height / 2 };
    const display = screen.getDisplayNearestPoint(targetCenter);
    const { workArea } = display;
    const minY = display.bounds.y - GHOST_VERTICAL_BOUNDS.top;
    const maxX = Math.max(workArea.x, workArea.x + workArea.width - windowBounds.width);
    const maxY = display.bounds.y + display.bounds.height - GHOST_VERTICAL_BOUNDS.bottom;
    state.window.main.setPosition(
      Math.min(maxX, Math.max(workArea.x, targetX)),
      Math.min(maxY, Math.max(minY, targetY))
    );
  }

  function setShortcutHelpWindowExpanded(expanded) {
    if (!state.window.main || state.window.main.isDestroyed() || expanded === state.window.shortcutHelpExpanded) return;
    const bounds = state.window.main.getBounds();
    const display = screen.getDisplayNearestPoint({
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2
    });
    const { workArea } = display;

    if (expanded) {
      const width = Math.min(SHORTCUT_WINDOW_WIDTH, workArea.width);
      const maxX = Math.max(workArea.x, workArea.x + workArea.width - width);
      const x = Math.min(maxX, Math.max(workArea.x, bounds.x));
      state.window.shortcutHelpOffset = x - bounds.x;
      state.window.shortcutHelpExpanded = true;
      state.window.main.setBounds({ x, y: bounds.y, width, height: WINDOW_SIZE.height });
      return;
    }

    const maxX = Math.max(workArea.x, workArea.x + workArea.width - WINDOW_SIZE.width);
    const x = Math.min(maxX, Math.max(workArea.x, bounds.x - state.window.shortcutHelpOffset));
    state.window.shortcutHelpExpanded = false;
    state.window.shortcutHelpOffset = 0;
    state.window.main.setBounds({ x, y: bounds.y, ...WINDOW_SIZE });
  }

  function beginWindowDrag(event) {
    if (event.sender !== state.window.main?.webContents || !state.window.main || state.window.main.isDestroyed()) return;
    state.window.main.setIgnoreMouseEvents(false);
    const [windowX, windowY] = state.window.main.getPosition();
    const pointer = screen.getCursorScreenPoint();
    state.drag.origin = { pointerX: pointer.x, pointerY: pointer.y, windowX, windowY };
    clearInterval(state.drag.timer);
    state.drag.timer = setInterval(updateDraggedWindow, 16);
  }

  function endWindowDrag(event) {
    if (event.sender !== state.window.main?.webContents) return;
    state.drag.origin = null;
    clearInterval(state.drag.timer);
  }

  function createWindow() {
    state.window.main = new BrowserWindow({
      ...WINDOW_SIZE,
      frame: false,
      transparent: true,
      hasShadow: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    state.window.main.setAlwaysOnTop(true, 'floating');
    state.window.main.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    state.window.main.setIgnoreMouseEvents(true, { forward: true });
    state.window.main.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    state.window.main.once('ready-to-show', async () => {
      placeWindow();
      state.window.main.show();
      updateMood();
      try {
        const greeting = await askOllama('startup', 'The user just opened the app. Greet them.');
        state.window.main?.webContents.send('say', { text: greeting, mood: state.mood.current });
      } catch (error) {
        console.warn('Boo-buddy could not get a startup greeting from Ollama:', error.message);
        state.window.main?.webContents.send('say', {
          text: 'I cannot reach my local Ollama model right now. Please check that Ollama is running.',
          mood: state.mood.current
        });
      }
      if (!state.settings.onboardingSeen) {
        state.window.main?.webContents.send('onboarding', { model: state.settings.model });
        state.settings.onboardingSeen = true;
        saveSettings().catch((error) => console.error('Could not save onboarding state:', error));
      }
    });
    state.window.main.on('close', (event) => {
      if (!state.window.isQuitting) event.preventDefault();
    });
    state.window.main.on('moved', () => {
      if (state.window.main && !state.window.main.isDestroyed()) {
        state.window.lastMoveAt = Date.now();
        const [x, y] = state.window.main.getPosition();
        state.settings.position = [x - state.window.shortcutHelpOffset, y];
        clearTimeout(state.window.positionSaveTimer);
        state.window.positionSaveTimer = setTimeout(() => {
          saveSettings().catch((error) => console.error('Could not save window position:', error));
        }, 400);
      }
    });
    state.window.main.on('closed', () => { state.window.main = null; });
  }

  return {
    beginWindowDrag,
    createWindow,
    endWindowDrag,
    getWindow,
    setShortcutHelpWindowExpanded,
    wanderWindow
  };
}

module.exports = { createWindowManager };

function createTimers({ state, getWindow, updateMood, speak }) {
  function scheduleQuips() {
    clearInterval(state.timers.quip);
    const minutes = Math.min(60, Math.max(1, Number(state.settings.quipFrequency) || 6));
    state.timers.quip = setInterval(() => {
      updateMood();
      if (state.mood.current === 'lonely') {
        getWindow()?.webContents.send('lonely');
        return;
      }
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const weekday = new Date().toLocaleDateString([], { weekday: 'long' });
      const quietMinutes = Math.floor((Date.now() - state.mood.lastInteraction) / 60000);
      speak('idle', `It is ${time} on a ${weekday}. The user has been quiet for ${quietMinutes} minutes. Say something.`);
    }, minutes * 60 * 1000);
  }

  function scheduleMidnight() {
    clearTimeout(state.timers.midnight);
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    state.timers.midnight = setTimeout(() => {
      if (state.timers.midnightDate !== nextMidnight.toDateString()) {
        state.timers.midnightDate = nextMidnight.toDateString();
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        speak('midnight', `It is ${time}, past midnight. Gently nudge the user to rest.`);
      }
      scheduleMidnight();
    }, nextMidnight.getTime() - now.getTime());
  }

  return { scheduleMidnight, scheduleQuips };
}

module.exports = { createTimers };

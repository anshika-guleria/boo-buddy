function createMoodManager(state, getWindow) {
  function getAutoMood(date = new Date(), lastInteraction = state.mood.lastInteraction) {
    const month = date.getMonth();
    const day = date.getDate();
    if (month === 9 && day >= 25) return 'spooky';
    if (month === 10 && day >= 1 && day <= 2) return 'marigold';
    if (date.getHours() >= 0 && date.getHours() < 5) return 'sleepy';
    if (date.getTime() - lastInteraction >= 30 * 60 * 1000) return 'lonely';
    return 'cheery';
  }

  function setMood(mood) {
    state.mood.current = state.mood.override === 'auto' ? (state.mood.temporary || mood) : state.mood.override;
    getWindow()?.webContents.send('mood', state.mood.current);
  }

  function updateMood() {
    setMood(getAutoMood());
  }

  function setTemporaryMood(mood, duration = 120000) {
    clearTimeout(state.mood.temporaryTimer);
    state.mood.temporary = mood;
    state.mood.temporaryTimer = setTimeout(() => {
      state.mood.temporary = null;
      updateMood();
    }, duration);
    updateMood();
  }

  function isQuietNow(date = new Date()) {
    const hour = date.getHours();
    return state.settings.quietHours && (hour >= 22 || hour < 8);
  }

  return { getAutoMood, isQuietNow, setMood, setTemporaryMood, updateMood };
}

module.exports = { createMoodManager };

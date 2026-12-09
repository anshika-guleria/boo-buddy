const { MAX_REPLY_WORDS, MOOD_STYLES, SYSTEM_PROMPT } = require('./constants');

function normalizeReply(raw) {
  return String(raw || '').replace(/["*]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
}

function trimToSentence(text, maxWords = MAX_REPLY_WORDS) {
  const words = text.split(' ');
  if (words.length <= maxWords) return text;
  const cut = words.slice(0, maxWords).join(' ');
  const lastEnd = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
  return lastEnd > 0 ? cut.slice(0, lastEnd + 1) : `${cut}…`;
}

function createOllamaClient(state) {
  async function askOllama(trigger, message, mood = state.mood.current, history = []) {
    const style = MOOD_STYLES[mood] || MOOD_STYLES.cheery;
    const system = SYSTEM_PROMPT
      .replace('{ghostName}', state.settings.ghostName)
      .replace('{mood}', mood)
      .replace('{moodStyle}', style);
    let lastError;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const requestTimeout = trigger === 'startup' && attempt === 0 ? 60000 : 15000;
      const timeout = setTimeout(() => controller.abort(), requestTimeout);
      try {
        const response = await fetch('http://localhost:11434/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: state.settings.model,
            messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: message }],
            stream: false,
            keep_alive: '30m',
            options: { temperature: 0.8, top_p: 0.9, num_predict: MAX_REPLY_WORDS }
          })
        });
        if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}`);
        const data = await response.json();
        const reply = normalizeReply(data.message?.content);
        if (reply) return trimToSentence(reply);
        lastError = new Error('Ollama returned an empty reply.');
      } catch (error) {
        lastError = error;
      } finally {
        clearTimeout(timeout);
      }
    }
    console.warn(`Ollama could not answer ${trigger}:`, lastError?.message || 'Unknown Ollama error.');
    throw new Error(`Ollama could not reply. Check that Ollama is running and ${state.settings.model} is installed.`);
  }

  return { askOllama };
}

module.exports = { createOllamaClient, normalizeReply, trimToSentence };

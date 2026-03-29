const OpenAI = require('openai');

let client = null;

function getClient() {
  if (!client) {
    const apiKey = process.env.GROK_API_KEY;
    if (!apiKey) {
      console.warn('[Grok] WARNING: GROK_API_KEY is not set');
    }
    client = new OpenAI({
      apiKey: apiKey || 'missing-key',
      baseURL: 'https://api.groq.com/openai/v1',
    });
  }
  return client;
}

/**
 * Stream a Grok response, calling onChunk(token) for each token received.
 * @param {Array} messages - OpenAI-style messages array
 * @param {Function} onChunk - callback(token: string)
 */
async function streamGrokResponse(messages, onChunk) {
  const grok = getClient();

  const stream = await grok.chat.completions.create({
    model: 'llama-3.1-8b-instant',
    messages,
    stream: true,
  });

  for await (const chunk of stream) {
    const token = chunk.choices?.[0]?.delta?.content;
    if (token) {
      await onChunk(token);
    }
  }
}

/**
 * Get a full (non-streamed) Grok response.
 * @param {Array} messages - OpenAI-style messages array
 * @returns {Promise<string>} - Full response text
 */
async function getGrokResponse(messages) {
  const grok = getClient();

  const response = await grok.chat.completions.create({
    model: 'llama-3.1-8b-instant',
    messages,
    stream: false,
  });

  return response.choices?.[0]?.message?.content || '';
}

module.exports = { streamGrokResponse, getGrokResponse };

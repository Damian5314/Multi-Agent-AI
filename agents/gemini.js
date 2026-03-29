const { GoogleGenerativeAI } = require('@google/generative-ai');

let genAI = null;

function getClient() {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('[Gemini] WARNING: GEMINI_API_KEY is not set');
    }
    genAI = new GoogleGenerativeAI(apiKey || 'missing-key');
  }
  return genAI;
}

/**
 * Convert OpenAI-style messages to Gemini format.
 * Extracts system prompt separately (as systemInstruction).
 * @param {Array} messages
 * @returns {{ systemInstruction: string|null, history: Array, lastUserMessage: string }}
 */
function convertMessages(messages) {
  let systemInstruction = null;
  const history = [];
  let lastUserMessage = '';

  for (const msg of messages) {
    if (msg.role === 'system') {
      systemInstruction = msg.content;
    } else if (msg.role === 'user') {
      lastUserMessage = msg.content;
      // Add to history only if not the last message (we send the last one separately)
      history.push({ role: 'user', parts: [{ text: msg.content }] });
    } else if (msg.role === 'assistant') {
      history.push({ role: 'model', parts: [{ text: msg.content }] });
    }
  }

  // Remove the last user message from history (it will be sent as the current message)
  const historyWithoutLast = history.slice(0, -1);

  return { systemInstruction, history: historyWithoutLast, lastUserMessage };
}

/**
 * Stream a Gemini response, calling onChunk(token) for each token received.
 * @param {Array} messages - OpenAI-style messages array
 * @param {Function} onChunk - callback(token: string)
 */
async function streamGeminiResponse(messages, onChunk) {
  const ai = getClient();
  const { systemInstruction, history, lastUserMessage } = convertMessages(messages);

  const modelConfig = {
    model: 'gemini-2.5-flash-lite',
  };
  if (systemInstruction) {
    modelConfig.systemInstruction = systemInstruction;
  }

  const model = ai.getGenerativeModel(modelConfig);

  const chat = model.startChat({ history });
  const result = await chat.sendMessageStream(lastUserMessage);

  for await (const chunk of result.stream) {
    const token = chunk.text();
    if (token) {
      await onChunk(token);
    }
  }
}

/**
 * Get a full (non-streamed) Gemini response.
 * @param {Array} messages - OpenAI-style messages array
 * @returns {Promise<string>} - Full response text
 */
async function getGeminiResponse(messages) {
  const ai = getClient();
  const { systemInstruction, history, lastUserMessage } = convertMessages(messages);

  const modelConfig = {
    model: 'gemini-2.5-flash-lite',
  };
  if (systemInstruction) {
    modelConfig.systemInstruction = systemInstruction;
  }

  const model = ai.getGenerativeModel(modelConfig);

  const chat = model.startChat({ history });
  const result = await chat.sendMessage(lastUserMessage);
  return result.response.text();
}

module.exports = { streamGeminiResponse, getGeminiResponse };

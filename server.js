require('dotenv').config();

const express = require('express');
const path = require('path');
const { runBoardroom } = require('./boardroom');

const app = express();
const PORT = process.env.PORT || 3000;

// Warn if API keys are missing
if (!process.env.GROK_API_KEY) {
  console.warn('[Server] WARNING: GROK_API_KEY is not set in .env');
}
if (!process.env.GEMINI_API_KEY) {
  console.warn('[Server] WARNING: GEMINI_API_KEY is not set in .env');
}

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// POST /api/ask - SSE endpoint
app.post('/api/ask', async (req, res) => {
  const { question } = req.body;

  if (!question || typeof question !== 'string' || question.trim() === '') {
    return res.status(400).json({ error: 'Question is required' });
  }

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering if applicable
  res.flushHeaders();

  // Keep connection alive
  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 15000);

  const sseCallback = (event) => {
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch (err) {
      console.error('[Server] Error writing SSE event:', err.message);
    }
  };

  try {
    await runBoardroom(question.trim(), sseCallback);
  } catch (err) {
    console.error('[Server] runBoardroom error:', err);
    sseCallback({ type: 'error', message: err.message });
    sseCallback({ type: 'done' });
  } finally {
    clearInterval(keepAlive);
    res.end();
  }
});

// Fallback: serve index.html for any non-API route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`[Server] AI Boardroom running at http://localhost:${PORT}`);
});

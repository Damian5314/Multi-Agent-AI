/* ============================================================
   AI Boardroom - Frontend Application
   ============================================================ */

// Phase metadata
const PHASES = {
  1: { label: 'Opening', separator: 'Openingsstatements' },
  2: { label: 'Discussie', separator: 'Discussie Ronde' },
  3: { label: 'Synthese', separator: 'Synthese' },
};

// State
let currentPhase = 0;
let isRunning = false;

// Active message bubbles (one per agent, reused within same message block)
const activeBubbles = { grok: null, gemini: null };

// Typewriter buffers
const typewriterBuffers = { grok: [], gemini: [] };
const typewriterActive = { grok: false, gemini: false };

/* ------------------------------------------------------------
   DOM References
   ------------------------------------------------------------ */
const form = document.getElementById('question-form');
const questionInput = document.getElementById('question-input');
const submitBtn = document.getElementById('submit-btn');
const phaseIndicator = document.getElementById('phase-indicator');
const phaseStatusText = document.getElementById('phase-status-text');
const statusBar = document.getElementById('status-bar');

const agentEls = {
  grok: {
    card: document.getElementById('grok-card'),
    messages: document.getElementById('grok-messages'),
    status: document.getElementById('grok-status'),
    empty: document.getElementById('grok-empty'),
  },
  gemini: {
    card: document.getElementById('gemini-card'),
    messages: document.getElementById('gemini-messages'),
    status: document.getElementById('gemini-status'),
    empty: document.getElementById('gemini-empty'),
  },
};

/* ------------------------------------------------------------
   UI Helpers
   ------------------------------------------------------------ */

function setButtonLoading(loading) {
  if (loading) {
    submitBtn.disabled = true;
    submitBtn.classList.add('btn-loading');
  } else {
    submitBtn.disabled = false;
    submitBtn.classList.remove('btn-loading');
  }
}

function showStatus(message, type = '') {
  statusBar.textContent = message;
  statusBar.className = 'status-bar' + (type ? ` ${type}` : '');
  statusBar.style.display = '';
}

function hideStatus() {
  statusBar.style.display = 'none';
}

function clearBoards() {
  for (const agent of ['grok', 'gemini']) {
    const el = agentEls[agent];
    // Remove all children except the empty state
    el.messages.innerHTML = '';
    const emptyDiv = document.createElement('div');
    emptyDiv.className = 'empty-state';
    emptyDiv.id = `${agent}-empty`;
    emptyDiv.innerHTML = agent === 'grok'
      ? '<div class="empty-state-icon">&#129302;</div><div>Grok staat klaar om te antwoorden</div>'
      : '<div class="empty-state-icon">&#10024;</div><div>Gemini staat klaar om te antwoorden</div>';
    el.messages.appendChild(emptyDiv);
    agentEls[agent].empty = emptyDiv;

    el.card.classList.remove('speaking');
    el.status.textContent = 'Wacht op vraag...';
    activeBubbles[agent] = null;
    typewriterBuffers[agent] = [];
    typewriterActive[agent] = false;
  }
}

function resetPhaseIndicator() {
  phaseIndicator.classList.add('hidden');
  phaseStatusText.textContent = '';
  for (let i = 1; i <= 3; i++) {
    const step = document.getElementById(`phase-step-${i}`);
    step.className = 'phase-step';
  }
  currentPhase = 0;
}

function updatePhaseIndicator(phase) {
  phaseIndicator.classList.remove('hidden');
  currentPhase = phase;

  for (let i = 1; i <= 3; i++) {
    const step = document.getElementById(`phase-step-${i}`);
    step.className = 'phase-step';
    if (i < phase) {
      step.classList.add('done-phase');
    } else if (i === phase) {
      step.classList.add(`active-${phase}`);
    }
  }

  const phaseNames = {
    1: 'Openingsstatements',
    2: 'Discussie Ronde',
    3: 'Synthese',
  };
  phaseStatusText.textContent = phaseNames[phase] || '';
}

/* ------------------------------------------------------------
   Phase Separators
   ------------------------------------------------------------ */

function addPhaseSeparatorToAll(phase) {
  const labels = {
    1: 'Opening',
    2: 'Discussie Ronde',
    3: 'Synthese',
  };
  for (const agent of ['grok', 'gemini']) {
    const sep = document.createElement('div');
    sep.className = `phase-separator phase-sep-${phase}`;
    sep.innerHTML = `
      <div class="phase-separator-line"></div>
      <div class="phase-separator-label">${labels[phase] || `Fase ${phase}`}</div>
      <div class="phase-separator-line"></div>
    `;
    removeEmptyState(agent);
    agentEls[agent].messages.appendChild(sep);
    // Start a new bubble block after separator
    activeBubbles[agent] = null;
  }
}

function removeEmptyState(agent) {
  const emptyEl = agentEls[agent].empty;
  if (emptyEl && emptyEl.parentNode) {
    emptyEl.parentNode.removeChild(emptyEl);
    agentEls[agent].empty = null;
  }
}

/* ------------------------------------------------------------
   Message Bubbles & Typewriter
   ------------------------------------------------------------ */

function ensureActiveBubble(agent) {
  if (!activeBubbles[agent]) {
    removeEmptyState(agent);
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble active';
    bubble.textContent = '';
    agentEls[agent].messages.appendChild(bubble);
    activeBubbles[agent] = bubble;
  }
  return activeBubbles[agent];
}

function finalizeActiveBubble(agent) {
  const bubble = activeBubbles[agent];
  if (bubble) {
    bubble.classList.remove('active');
    activeBubbles[agent] = null;
  }
}

function scrollToBottom(agent) {
  const el = agentEls[agent].messages;
  el.scrollTop = el.scrollHeight;
}

/**
 * Typewriter effect: buffer tokens and write them out smoothly.
 */
function enqueueToken(agent, token) {
  typewriterBuffers[agent].push(token);
  if (!typewriterActive[agent]) {
    processTypewriterBuffer(agent);
  }
}

function processTypewriterBuffer(agent) {
  if (typewriterBuffers[agent].length === 0) {
    typewriterActive[agent] = false;
    return;
  }
  typewriterActive[agent] = true;

  // Drain up to 3 tokens per frame for smoothness
  const batch = typewriterBuffers[agent].splice(0, 3).join('');
  const bubble = ensureActiveBubble(agent);
  bubble.textContent += batch;
  scrollToBottom(agent);

  // Schedule next frame
  requestAnimationFrame(() => processTypewriterBuffer(agent));
}

/* ------------------------------------------------------------
   Agent speaking state
   ------------------------------------------------------------ */

function setAgentSpeaking(agent, speaking) {
  if (speaking) {
    agentEls[agent].card.classList.add('speaking');
  } else {
    agentEls[agent].card.classList.remove('speaking');
  }
}

/* ------------------------------------------------------------
   SSE Event Handling
   ------------------------------------------------------------ */

function handleSSEEvent(event) {
  switch (event.type) {
    case 'phase':
      handlePhaseEvent(event);
      break;
    case 'token':
      handleTokenEvent(event);
      break;
    case 'done':
      handleDoneEvent();
      break;
    case 'error':
      handleErrorEvent(event);
      break;
    default:
      console.warn('[App] Unknown event type:', event.type);
  }
}

function handlePhaseEvent(event) {
  if (event.status === 'start') {
    updatePhaseIndicator(event.phase);
    addPhaseSeparatorToAll(event.phase);
    showStatus(`Fase ${event.phase}: ${['', 'Openingsstatements', 'Discussie Ronde', 'Synthese'][event.phase]}...`);
  } else if (event.status === 'end') {
    // Finalize active bubbles when a phase ends
    finalizeActiveBubble('grok');
    finalizeActiveBubble('gemini');
    setAgentSpeaking('grok', false);
    setAgentSpeaking('gemini', false);
    agentEls.grok.status.textContent = 'Klaar met fase ' + event.phase;
    agentEls.gemini.status.textContent = 'Klaar met fase ' + event.phase;
  }
}

function handleTokenEvent(event) {
  const agent = event.agent;
  if (!agent || !agentEls[agent]) return;

  setAgentSpeaking(agent, true);
  agentEls[agent].status.textContent = 'Aan het typen...';
  enqueueToken(agent, event.content);
}

function handleDoneEvent() {
  // Flush any remaining buffered tokens by waiting for typewriter to finish
  const checkDone = () => {
    if (typewriterBuffers.grok.length > 0 || typewriterBuffers.gemini.length > 0
        || typewriterActive.grok || typewriterActive.gemini) {
      setTimeout(checkDone, 100);
      return;
    }
    finalizeDone();
  };
  checkDone();
}

function finalizeDone() {
  finalizeActiveBubble('grok');
  finalizeActiveBubble('gemini');
  setAgentSpeaking('grok', false);
  setAgentSpeaking('gemini', false);
  agentEls.grok.status.textContent = 'Discussie afgerond';
  agentEls.gemini.status.textContent = 'Discussie afgerond';
  phaseStatusText.textContent = 'Afgerond';
  showStatus('Discussie afgerond. Alle AI\'s hebben hun standpunt bepaald.', 'success');
  setButtonLoading(false);
  isRunning = false;
}

function handleErrorEvent(event) {
  console.error('[App] Server error:', event.message);
  showStatus('Fout: ' + (event.message || 'Onbekende fout'), 'error');
}

/* ------------------------------------------------------------
   Form Submit & SSE Stream
   ------------------------------------------------------------ */

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const question = questionInput.value.trim();
  if (!question || isRunning) return;

  isRunning = true;
  setButtonLoading(true);
  hideStatus();
  clearBoards();
  resetPhaseIndicator();

  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Onbekende serverfout' }));
      throw new Error(err.error || `HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Parse SSE lines
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line in buffer

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;
          try {
            const event = JSON.parse(jsonStr);
            handleSSEEvent(event);
          } catch (parseErr) {
            console.warn('[App] Failed to parse SSE data:', jsonStr);
          }
        }
      }
    }

    // Process any remaining buffer
    if (buffer.startsWith('data: ')) {
      const jsonStr = buffer.slice(6).trim();
      if (jsonStr) {
        try {
          const event = JSON.parse(jsonStr);
          handleSSEEvent(event);
        } catch (_) {}
      }
    }

  } catch (err) {
    console.error('[App] Fetch error:', err);
    showStatus('Verbindingsfout: ' + err.message, 'error');
    setButtonLoading(false);
    isRunning = false;
  }
});

// Allow Ctrl+Enter to submit
questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    form.requestSubmit();
  }
});

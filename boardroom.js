const { streamGrokResponse } = require('./agents/grok');
const { streamGeminiResponse } = require('./agents/gemini');

/**
 * Run the AI Boardroom discussion.
 * @param {string} question - The user's question
 * @param {Function} sseCallback - callback(event: object)
 */
async function runBoardroom(question, sseCallback) {
  try {
    // ===================================================================
    // PHASE 1 - Opening Statements (parallel)
    // ===================================================================
    sseCallback({ type: 'phase', phase: 1, status: 'start' });

    let grokInitialAnswer = '';
    let geminiInitialAnswer = '';

    const grokPhase1Messages = [
      {
        role: 'system',
        content:
          'Je bent Grok, een AI in een boardroom discussie. Geef een grondig en inzichtelijk antwoord op de gestelde vraag. Wees duidelijk, gestructureerd en informatief. Antwoord altijd in het Nederlands.',
      },
      { role: 'user', content: question },
    ];

    const geminiPhase1Messages = [
      {
        role: 'system',
        content:
          'Je bent Gemini, een AI in een boardroom discussie. Geef een grondig en inzichtelijk antwoord op de gestelde vraag. Wees duidelijk, gestructureerd en informatief. Antwoord altijd in het Nederlands.',
      },
      { role: 'user', content: question },
    ];

    // Run both opening statements in parallel
    await Promise.all([
      (async () => {
        try {
          await streamGrokResponse(grokPhase1Messages, (token) => {
            grokInitialAnswer += token;
            sseCallback({ type: 'token', agent: 'grok', content: token });
          });
        } catch (err) {
          sseCallback({ type: 'error', message: `Grok Phase 1 error: ${err.message}` });
        }
      })(),
      (async () => {
        try {
          await streamGeminiResponse(geminiPhase1Messages, (token) => {
            geminiInitialAnswer += token;
            sseCallback({ type: 'token', agent: 'gemini', content: token });
          });
        } catch (err) {
          sseCallback({ type: 'error', message: `Gemini Phase 1 error: ${err.message}` });
        }
      })(),
    ]);

    sseCallback({ type: 'phase', phase: 1, status: 'end' });

    // ===================================================================
    // PHASE 2 - Discussion Round 1 (sequential: Grok first, then Gemini)
    // ===================================================================
    sseCallback({ type: 'phase', phase: 2, status: 'start' });

    let grokDiscussionAnswer = '';
    let geminiDiscussionAnswer = '';

    // Grok responds to Gemini's answer
    const grokPhase2Messages = [
      {
        role: 'system',
        content:
          "Je bent Grok in een AI boardroom. Je hebt zojuist het antwoord van een andere AI gezien. Bespreek dit: waar ben je het mee eens, waar ben je het mee oneens, en welke belangrijke punten ontbreken? Wees constructief en inzichtelijk. Antwoord altijd in het Nederlands.",
      },
      { role: 'user', content: question },
      { role: 'assistant', content: grokInitialAnswer },
      {
        role: 'user',
        content: `De andere AI (Gemini) heeft de vraag als volgt beantwoord:\n\n${geminiInitialAnswer}\n\nBespreek nu het antwoord van Gemini. Waar ben je het mee eens? Waar ben je het mee oneens? Welke belangrijke punten ontbreken?`,
      },
    ];

    try {
      await streamGrokResponse(grokPhase2Messages, (token) => {
        grokDiscussionAnswer += token;
        sseCallback({ type: 'token', agent: 'grok', content: token });
      });
    } catch (err) {
      sseCallback({ type: 'error', message: `Grok Phase 2 error: ${err.message}` });
    }

    // Gemini responds to Grok's answer
    const geminiPhase2Messages = [
      {
        role: 'system',
        content:
          "Je bent Gemini in een AI boardroom. Je hebt zojuist het antwoord van een andere AI gezien. Bespreek dit: waar ben je het mee eens, waar ben je het mee oneens, en welke belangrijke punten ontbreken? Wees constructief en inzichtelijk. Antwoord altijd in het Nederlands.",
      },
      { role: 'user', content: question },
      { role: 'assistant', content: geminiInitialAnswer },
      {
        role: 'user',
        content: `De andere AI (Grok) heeft de vraag als volgt beantwoord:\n\n${grokInitialAnswer}\n\nGrok besprak daarna jouw antwoord en zei:\n\n${grokDiscussionAnswer}\n\nReageer nu: waar ben je het mee eens met Grok's perspectief? Waar ben je het mee oneens? Welke belangrijke synthese kun je bieden?`,
      },
    ];

    try {
      await streamGeminiResponse(geminiPhase2Messages, (token) => {
        geminiDiscussionAnswer += token;
        sseCallback({ type: 'token', agent: 'gemini', content: token });
      });
    } catch (err) {
      sseCallback({ type: 'error', message: `Gemini Phase 2 error: ${err.message}` });
    }

    sseCallback({ type: 'phase', phase: 2, status: 'end' });

    // ===================================================================
    // PHASE 3 - Synthesis (parallel)
    // ===================================================================
    sseCallback({ type: 'phase', phase: 3, status: 'start' });

    const discussionSummary = `
Oorspronkelijke vraag: ${question}

Grok's eerste antwoord:
${grokInitialAnswer}

Gemini's eerste antwoord:
${geminiInitialAnswer}

Grok's discussie/kritiek:
${grokDiscussionAnswer}

Gemini's reactie en synthese:
${geminiDiscussionAnswer}
`.trim();

    const grokPhase3Messages = [
      {
        role: 'system',
        content:
          'Op basis van de volledige boardroom discussie, geef je definitieve en beste antwoord op de oorspronkelijke vraag. Wees beknopt en stellig. Verwerk de beste inzichten van beide perspectieven. Antwoord altijd in het Nederlands.',
      },
      {
        role: 'user',
        content: `Hier is de volledige boardroom discussie:\n\n${discussionSummary}\n\nGeef nu je definitieve, samengevatte antwoord op de oorspronkelijke vraag: "${question}"`,
      },
    ];

    const geminiPhase3Messages = [
      {
        role: 'system',
        content:
          'Op basis van de volledige boardroom discussie, geef je definitieve en beste antwoord op de oorspronkelijke vraag. Wees beknopt en stellig. Verwerk de beste inzichten van beide perspectieven. Antwoord altijd in het Nederlands.',
      },
      {
        role: 'user',
        content: `Hier is de volledige boardroom discussie:\n\n${discussionSummary}\n\nGeef nu je definitieve, samengevatte antwoord op de oorspronkelijke vraag: "${question}"`,
      },
    ];

    await Promise.all([
      (async () => {
        try {
          await streamGrokResponse(grokPhase3Messages, (token) => {
            sseCallback({ type: 'token', agent: 'grok', content: token });
          });
        } catch (err) {
          sseCallback({ type: 'error', message: `Grok Phase 3 error: ${err.message}` });
        }
      })(),
      (async () => {
        try {
          await streamGeminiResponse(geminiPhase3Messages, (token) => {
            sseCallback({ type: 'token', agent: 'gemini', content: token });
          });
        } catch (err) {
          sseCallback({ type: 'error', message: `Gemini Phase 3 error: ${err.message}` });
        }
      })(),
    ]);

    sseCallback({ type: 'phase', phase: 3, status: 'end' });

    // ===================================================================
    // Done
    // ===================================================================
    sseCallback({ type: 'done' });
  } catch (err) {
    console.error('[Boardroom] Fatal error:', err);
    sseCallback({ type: 'error', message: `Boardroom error: ${err.message}` });
    sseCallback({ type: 'done' });
  }
}

module.exports = { runBoardroom };

(function () {
  const MAX_TURNS = 3;
  const MAX_HINTS = 2;

  const INITIAL_GREETING =
    "Welcome! Let's trace Binary Search together for Target = 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56] (indices 0–8).\n\n" +
    'Walk me through your trace covering all 5 checklist items: initial low/high, each mid & array[mid], how low/high updates, the final index, and the number of middle elements inspected.';

  const elements = {
    turnBadge: document.getElementById('turn-badge'),
    hintBadge: document.getElementById('hint-badge'),
    chatLog: document.getElementById('chat-log'),
    loadingIndicator: document.getElementById('loading-indicator'),
    summaryCard: document.getElementById('summary-card'),
    summaryLabelBadge: document.getElementById('summary-label-badge'),
    summaryReason: document.getElementById('summary-reason'),
    summaryNextStep: document.getElementById('summary-next-step'),
    workedSolutionSection: document.getElementById('worked-solution-section'),
    solutionTableBody: document.getElementById('solution-table-body'),
    solutionFinalNote: document.getElementById('solution-final-note'),
    chatForm: document.getElementById('chat-form'),
    learnerInput: document.getElementById('learner-input'),
    sendBtn: document.getElementById('send-btn'),
    showSolutionBtn: document.getElementById('show-solution-btn'),
    newRunBtn: document.getElementById('new-run-btn'),
    composerStatus: document.getElementById('composer-status'),
  };

  let state = createInitialState();
  let isLoading = false;

  function createInitialState() {
    return {
      turnCount: 0,
      hintsUsed: 0,
      clarificationUsed: false,
      runEnded: false,
      history: [],
    };
  }

  function formatTag(responseType, fallback) {
    const tags = [];
    if (responseType === 'clarification') {
      tags.push({ text: 'Clarifying Question', className: 'msg-tag msg-tag-clarify' });
    } else if (responseType === 'hint_1') {
      tags.push({ text: 'Hint 1', className: 'msg-tag msg-tag-hint' });
    } else if (responseType === 'hint_2') {
      tags.push({ text: 'Hint 2', className: 'msg-tag msg-tag-hint' });
    } else if (responseType === 'correct') {
      tags.push({ text: 'Correct Trace', className: 'msg-tag msg-tag-correct' });
    } else if (responseType === 'solution') {
      tags.push({ text: 'Solution Revealed', className: 'msg-tag' });
    } else if (responseType === 'off_topic' || responseType === 'prompt_injection') {
      tags.push({ text: 'Redirect', className: 'msg-tag' });
    }
    if (fallback) {
      tags.push({ text: 'Fallback Mode', className: 'msg-tag msg-tag-fallback' });
    }
    return tags;
  }

  function appendMessage({ role, content, turnNumber = null, responseType = null, fallback = false }) {
    const wrapper = document.createElement('div');
    wrapper.className = `message ${role === 'learner' ? 'message-learner' : 'message-tutor'}`;

    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const speaker = document.createElement('span');
    speaker.textContent = role === 'learner' ? 'You' : 'AI Tutor';
    meta.appendChild(speaker);

    if (turnNumber !== null) {
      const turnSpan = document.createElement('span');
      turnSpan.className = 'msg-tag';
      turnSpan.textContent = `Turn ${turnNumber} / ${MAX_TURNS}`;
      meta.appendChild(turnSpan);
    }

    if (role === 'tutor') {
      for (const tagInfo of formatTag(responseType, fallback)) {
        const tagEl = document.createElement('span');
        tagEl.className = tagInfo.className;
        tagEl.textContent = tagInfo.text;
        meta.appendChild(tagEl);
      }
    }

    const body = document.createElement('div');
    body.className = 'message-body';
    body.textContent = content;

    wrapper.appendChild(meta);
    wrapper.appendChild(body);
    elements.chatLog.appendChild(wrapper);
    elements.chatLog.scrollTop = elements.chatLog.scrollHeight;
  }

  function updateControlsUI() {
    elements.turnBadge.textContent = `Turn ${state.turnCount} / ${MAX_TURNS}`;
    elements.hintBadge.textContent = `Hints ${state.hintsUsed} / ${MAX_HINTS}`;

    const lockInputs = isLoading || state.runEnded;
    elements.learnerInput.disabled = lockInputs;
    elements.sendBtn.disabled = lockInputs;
    elements.showSolutionBtn.disabled = lockInputs;
    elements.loadingIndicator.hidden = !isLoading;

    if (state.runEnded) {
      elements.composerStatus.textContent =
        'This run has ended. Click "Start New Run" to practice again.';
    } else if (isLoading) {
      elements.composerStatus.textContent = 'Waiting for tutor response...';
    } else {
      elements.composerStatus.textContent =
        'Press Enter to send (Shift+Enter for a new line). Every submission counts as 1 turn.';
    }
  }

  function renderSummary(summary, workedSolution) {
    if (!summary) {
      elements.summaryCard.hidden = true;
      elements.workedSolutionSection.hidden = true;
      return;
    }

    elements.summaryCard.hidden = false;
    elements.summaryLabelBadge.textContent = summary.label;

    elements.summaryLabelBadge.className = 'understanding-badge';
    if (summary.label === 'Demonstrated Understanding') {
      elements.summaryLabelBadge.classList.add('badge-demonstrated');
    } else if (summary.label === 'Developing') {
      elements.summaryLabelBadge.classList.add('badge-developing');
    } else {
      elements.summaryLabelBadge.classList.add('badge-getting-started');
    }

    elements.summaryReason.textContent = summary.reason;
    elements.summaryNextStep.textContent = summary.nextStep;

    if (workedSolution && Array.isArray(workedSolution.steps)) {
      elements.workedSolutionSection.hidden = false;
      elements.solutionTableBody.textContent = '';

      for (const step of workedSolution.steps) {
        const tr = document.createElement('tr');

        const cells = [
          String(step.iteration),
          String(step.low),
          String(step.high),
          String(step.mid),
          String(step.midValue),
          `${step.comparison} → ${step.update}`,
        ];

        for (const text of cells) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        }
        elements.solutionTableBody.appendChild(tr);
      }

      elements.solutionFinalNote.textContent =
        `Final Result: Target 31 found at index ${workedSolution.finalIndex} with ${workedSolution.inspectedCount} middle elements inspected. ${workedSolution.explanation}`;
    } else {
      elements.workedSolutionSection.hidden = true;
    }
  }

  async function submitTurn({ message, action = 'message' }) {
    if (isLoading || state.runEnded) return;

    const priorState = {
      turnCount: state.turnCount,
      hintsUsed: state.hintsUsed,
      clarificationUsed: state.clarificationUsed,
      runEnded: state.runEnded,
      history: state.history.slice(),
    };

    const nextTurnNumber = state.turnCount + 1;
    const displayLearnerText =
      action === 'show_solution'
        ? '[Clicked Show Solution]'
        : message.trim().length > 0
          ? message
          : '[Empty submission]';

    appendMessage({
      role: 'learner',
      content: displayLearnerText,
      turnNumber: nextTurnNumber,
    });

    if (action !== 'show_solution') {
      elements.learnerInput.value = '';
    }

    isLoading = true;
    updateControlsUI();

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          action,
          state: priorState,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Request failed with status ${response.status}`);
      }

      // Sync authoritative state returned by the server (supports top-level and nested state)
      const serverState =
        data && typeof data.state === 'object' && data.state !== null ? data.state : {};
      const rawTurnCount = data?.turnCount ?? serverState.turnCount;
      const rawHintsUsed = data?.hintsUsed ?? serverState.hintsUsed;
      const rawClarificationUsed = data?.clarificationUsed ?? serverState.clarificationUsed;
      const rawRunEnded = data?.runEnded ?? serverState.runEnded;

      const parsedTurn = Number(rawTurnCount);
      const parsedHints = Number(rawHintsUsed);
      const nextTurnCount = Number.isFinite(parsedTurn)
        ? Math.max(0, Math.min(MAX_TURNS, Math.trunc(parsedTurn)))
        : Math.min(MAX_TURNS, priorState.turnCount + 1);
      const nextHintsUsed = Number.isFinite(parsedHints)
        ? Math.max(0, Math.min(MAX_HINTS, Math.trunc(parsedHints)))
        : priorState.hintsUsed;

      state = {
        turnCount: nextTurnCount,
        hintsUsed: nextHintsUsed,
        clarificationUsed: Boolean(rawClarificationUsed),
        runEnded: Boolean(rawRunEnded),
        history: [
          ...priorState.history,
          { role: 'learner', content: action === 'show_solution' ? 'Show Solution' : message },
          { role: 'tutor', content: data.tutorMessage },
        ],
      };

      // Immediately update Turn X / 3 and Hints X / 2 badges in the DOM
      updateControlsUI();

      appendMessage({
        role: 'tutor',
        content: data.tutorMessage,
        turnNumber: state.turnCount,
        responseType: data.responseType,
        fallback: Boolean(data.fallback),
      });

      if (state.runEnded && data.summary) {
        renderSummary(data.summary, data.workedSolution);
      }
    } catch (err) {
      appendMessage({
        role: 'tutor',
        content: `Unable to reach the tutor service (${err.message}). Please try again or start a new run.`,
        fallback: true,
      });
    } finally {
      isLoading = false;
      updateControlsUI();
      if (!state.runEnded) {
        elements.learnerInput.focus();
      }
    }
  }

  function resetRun() {
    if (isLoading) return;
    state = createInitialState();
    elements.chatLog.textContent = '';
    elements.learnerInput.value = '';
    renderSummary(null, null);
    appendMessage({
      role: 'tutor',
      content: INITIAL_GREETING,
    });
    updateControlsUI();
    elements.learnerInput.focus();
  }

  elements.chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitTurn({ message: elements.learnerInput.value, action: 'message' });
  });

  elements.learnerInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitTurn({ message: elements.learnerInput.value, action: 'message' });
    }
  });

  elements.showSolutionBtn.addEventListener('click', () => {
    submitTurn({ message: 'Show Solution', action: 'show_solution' });
  });

  elements.newRunBtn.addEventListener('click', resetRun);

  resetRun();
})();

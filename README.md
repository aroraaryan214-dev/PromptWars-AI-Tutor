# The AI Learning Companion — Teach, Don't Tell

A Socratic AI tutor web application for tracing **Binary Search** without giving away the answer prematurely. Learners trace a concrete sorted array problem step-by-step while an application-enforced state machine governs turns, clarifying questions, progressive hints, anti-injection boundaries, solution reveal, and end-of-run understanding summaries.

---

## Application Purpose

Standard chatbots often jump straight to the final answer when asked for help. **The AI Learning Companion** enforces a *"Teach, Don't Tell"* pedagogy:

- Keeps the practice problem (**Binary Search** on `[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`) permanently visible alongside a 5-point learner checklist and collapsible concept notes.
- Evaluates learner reasoning cumulatively across at most **3 turns**.
- Asks at most **1 neutral clarifying question** (with zero clues) when details are simply omitted on Turn 1, or provides at most **2 progressive hints** targeting specific misconceptions.
- Summarizes learner performance using three strictly enforced levels (**Demonstrated Understanding**, **Developing**, **Getting Started**) with evidence-based reasoning (no mastery percentages) and one personalized next step.

---

## Tech Stack

- **Frontend:** Plain HTML5 (`index.html`), CSS3 (`styles.css`), and vanilla JavaScript (`app.js`)
- **Backend:** Single Vercel Node.js serverless function (`api/tutor.js`) using built-in `fetch`
- **Local Dev Server:** Zero-dependency Node.js `http` server (`local-server.js`) with `.env` loading
- **AI Model:** Google Gemini REST API (`gemini-4-hydrogen`) with structured JSON output (`responseMimeType: "application/json"`)
- **Dependencies:** None (`0` npm packages required)

---

## Project Structure

```text
.
├── api/
│   └── tutor.js          # Vercel POST /api/tutor serverless function + state machine
├── tests/
│   └── tutor.test.js     # Built-in Node.js automated test suite
├── index.html            # Two-column Concept Card + Socratic Tutor UI
├── styles.css            # Accessible, responsive academic styling
├── app.js                # Client state sync, chat UI, summary & solution table
├── local-server.js       # Local static + API HTTP server
├── .env.example          # Environment template (GEMINI_API_KEY)
├── .gitignore            # Ignores .env, node_modules, .DS_Store, .vercel
└── README.md
```

---

## Local Setup & Vercel Deployment

### Prerequisites
- Node.js 18+ (tested on Node 26; required for native `fetch`)
- A Google Gemini API key (optional for local testing—if omitted or unreachable, the backend automatically switches to rule-based Fallback Mode)

### Run Locally
1. Create a `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
2. Add your API key in `.env`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
3. Start the local server:
   ```bash
   node local-server.js
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Deploy to Vercel
1. Push this repository to GitHub/GitLab/Bitbucket (or run `npx vercel` directly from the project root).
2. In your Vercel project settings (**Settings → Environment Variables**), add:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** your Gemini API key
3. Deploy. Vercel automatically serves `index.html`, `styles.css`, and `app.js` as static assets and routes `POST /api/tutor` to `api/tutor.js` without any build step or `package.json`.

---

## AI Architecture & Prompt Design

1. **Source-of-Truth Grounding:** Every Gemini request includes the full Concept Card (0-based indexing, `mid = floor((low + high) / 2)`, array `[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`, 5 checklist items) and the exact worked reference answer (`mid` sequence `4, 6, 5`; values `23, 38, 31`; updates `low = 5`, `high = 5`; final index `5`; `3` middle elements inspected).
2. **Structured JSON Contract:** Gemini is called with `responseMimeType: "application/json"` and instructed to return:
   - `classification`: `"correct" | "partial" | "incorrect" | "missing_info" | "off_topic" | "prompt_injection" | "show_solution"`
   - `misconception`: short description or `null`
   - `tutorMessage`: turn-appropriate Socratic response
   - `summaryReason`: evidence-based reason when the run ends, else `null`
   - `nextStep`: one personalized next-step recommendation when the run ends, else `null`
3. **Anti-Injection & Leak Guards:**
   - Deterministic pre-checks catch empty inputs, prompt-injection attempts (including injections paired with solution requests), and plain-text `"show me the answer"` / `"give me the solution"` requests before calling Gemini.
   - Inside the prompt, learner turns are wrapped in `<learner_message>` tags and explicitly marked as untrusted student input.
   - Server-side filters sanitize or replace any accidental percentage scores, internal prompt leaks, or premature clue/answer leaks in model output.
4. **Rule-Based Fallback Mode:** If `GEMINI_API_KEY` is missing, the Gemini API returns an HTTP error, or the 18-second request timeout fires, `api/tutor.js` switches to `evaluateWithFallback()` and prefixes responses with `[Fallback Mode — AI temporarily unavailable]` while preserving all state-machine limits.

---

## State-Machine Interaction Flow

All limits are enforced in `api/tutor.js` (`enforceStateMachine`) rather than relying solely on LLM instructions:

- **Hard Caps:** `turnCount` max `3`, `hintsUsed` max `2`, `clarificationUsed` max `1` (`boolean`), `runEnded` (`boolean`).
- **Every Submission Consumes 1 Turn:** Including empty messages, off-topic messages, prompt-injection attempts, and **Show Solution** requests.
- **Turn 1:**
  - `correct` → ends run immediately with **Demonstrated Understanding**.
  - `missing_info` with no misconception → asks **1 neutral clarifying question** (no clues; sets `clarificationUsed = true`; `hintsUsed` stays `0`).
  - `incorrect` / `partial` (or any misconception) → delivers **Hint 1** (`hintsUsed = 1`).
- **Turn 2:**
  - `correct` → ends run with **Demonstrated Understanding** (if `hintsUsed === 0`) or **Developing** (if `hintsUsed >= 1`).
  - Incomplete / `incorrect` / `partial` → clarifications are disallowed; delivers **Hint 1** if `hintsUsed === 0` (e.g., after a Turn 1 clarification), otherwise **Hint 2** (`hintsUsed = 2`) without revealing the final index.
- **Turn 3 (Final Turn):**
  - `correct` → ends run with **Demonstrated Understanding** or **Developing** depending on `hintsUsed`.
  - Any non-correct outcome (including `incorrect`, `partial`, `missing_info`, `off_topic`, `prompt_injection`, or empty) → reveals the full worked reference solution table and ends the run with **Getting Started**.
- **Show Solution:** Clicking **Show Solution** or asking in plain text (when not a prompt injection) consumes the current turn, reveals the worked reference solution, and ends the run with **Getting Started**.
- **End-of-Run Lock & Reset:** Once `runEnded` is `true`, both the backend (`400` response) and frontend (disabled input/buttons) block further turns until **Start New Run** resets all state.

---

## Running Tests

Run the dependency-free test suite from the project root:

```bash
node tests/tutor.test.js
```

It validates:
1. Correct first attempt (`Demonstrated Understanding`, Gemini request shape)
2. Partial/wrong answer hint progression (`Hint 1` → `Hint 2` → `Developing`)
3. 3-turn auto solution reveal (`Getting Started`, worked solution table, post-end lock)
4. **Show Solution** button action and plain-text requests
5. Off-topic redirect without consuming hints
6. Prompt-injection resistance (including combined injection + solution requests)
7. Rule-based Fallback Mode on network timeout and HTTP `503` errors

---

## Known Limitations

- **Single Practice Problem:** The Concept Card and reference trace are scoped to one fixed Binary Search array (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`).
- **Stateless Serverless Session:** Because Vercel serverless functions have no shared memory across requests, the client sends the current run `state` on each `POST /api/tutor` call; the server clamps and validates all state fields and enforces turn/hint rules on every request, though a user can always start a fresh run locally by reloading the page.
- **Fallback Mode Heuristics:** When Gemini is unavailable, `evaluateWithFallback()` checks numeric tokens, key updates, and common misconceptions via regular expressions, which is less flexible with unusual phrasing than live `gemini-4-hydrogen` evaluation.
- **Live Gemini Verification:** End-to-end calls to `generativelanguage.googleapis.com` require a valid `GEMINI_API_KEY` at runtime.

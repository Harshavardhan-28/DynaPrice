# DynaPrice Mini Project

This repository now includes all requested LO deliverables:

1. Black-box and white-box testing with automated unit tests.
2. Selenium browser automation for end-to-end validation.
3. Basic DevOps CI/CD using GitHub Actions for a simple Python app.
4. A simple LangGraph chatbot agent showing perception, decision, and action.
5. A simple LangGraph multi-agent negotiation (buyer and seller) showing coordination.

## Setup

### Node.js app (dashboard + tests)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Python app for CI/CD deliverable

```bash
cd python_service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -q
```

### LangGraph agent demos

```bash
cd agents
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY="your_key_here"
# optional model override
# export GEMINI_MODEL="gemini-2.0-flash"
python chatbot_agent.py
python multi_agent_negotiation.py
```

Notes:
- Agents are now LLM-backed (Gemini) and perform intelligent perception, decision, and action.
- `chatbot_agent.py` uses Gemini for intent perception, action planning, and final response.
- `multi_agent_negotiation.py` uses Gemini for buyer/seller proposals each round.
- API key is read from `GEMINI_API_KEY` (or `GOOGLE_API_KEY`).

## Testing Deliverables

Detailed report:
- `TESTING_REPORT.md`

### Unit tests

```bash
npm run test
npm run test:coverage
```

Test suites:
- `tests/unit/blackbox-boundary.test.ts`
- `tests/unit/whitebox-basis-path.test.ts`

### Selenium automation

```bash
# Keep app running in another terminal
npm run dev

# Run browser automation
npm run e2e:selenium
```

Optional environment overrides:
- `E2E_BASE_URL` (default: `http://localhost:3000`)
- `E2E_CSV_PATH` (default: `demo.csv`)

Selenium script:
- `tests/selenium/dashboard-flow.mjs`

## DevOps CI/CD

GitHub Actions workflow:
- `.github/workflows/python-ci-cd.yml`

Pipeline behavior:
1. CI job installs dependencies and runs pytest in `python_service`.
2. CD job (on push to main/master) bundles `python_service` and uploads a release artifact.

Simple Python app for pipeline:
- `python_service/app.py`
- `python_service/tests/test_app.py`

## Agent Deliverables

Simple agent (perception -> decision -> action):
- `agents/chatbot_agent.py`

Multi-agent system (buyer <-> seller coordination):
- `agents/multi_agent_negotiation.py`

Both are implemented with LangGraph.

# Codeweft

[![CI](https://github.com/Mohamed-Elkiky/Codeweft/actions/workflows/ci.yml/badge.svg)](https://github.com/Mohamed-Elkiky/Codeweft/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Run locally

Requires Docker Desktop.

```bash
cp .env.example .env
docker compose up --build
```

On Windows PowerShell use `copy .env.example .env` instead of `cp`.

- Frontend: http://localhost:5173
- Backend: http://localhost:8001
- Health check: http://localhost:8001/health
- API docs: http://localhost:8001/docs

Stop with `Ctrl+C`, or `docker compose down`.

## Backend development (without Docker)

Requires Python 3.12+.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

On Windows PowerShell activate with `.venv\Scripts\Activate.ps1` instead.

Run the same checks as CI:

```bash
ruff format .
ruff check .
mypy codeweft_core app tests
pytest -q
```

Start the API on its own with `uvicorn app.main:app --reload --port 8001`.

## Frontend development (without Docker)

Requires Node 20+ (CI uses 22).

```bash
cd frontend
npm ci
npm run dev
```

Opens on http://localhost:5173 and talks to the backend at http://localhost:8001 (override with `VITE_API_URL` in `.env`). Start the backend first. The graph updates as you type, and shows "Reconnecting…" while the backend is down.

Run the same checks as CI:

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

The Monaco editor loads from a CDN, so the editor needs an internet connection for now.

## Docs

- [Graph schema](docs/schema.md)
- [Parser](docs/parser.md)

## License

[MIT](LICENSE) © 2026 Mohamed Elkiky and Ahmed Elsaman
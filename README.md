# Codeweft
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

Stop with `Ctrl+C`, or `docker compose down`.
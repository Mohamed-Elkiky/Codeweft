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

Stop with `Ctrl+C`, or `docker compose down`.

## License

[MIT](LICENSE) © 2026 Mohamed Elkiky and Ahmed Elsaman
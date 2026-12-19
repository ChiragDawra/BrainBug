# Contributing to BrainBug

1. Branch from `main`: `feat/<name>` or `fix/<name>`.
2. Backend: `cd brainbug-backend && npm install && npm test`.
3. Frontend: `cd brainbug-frontend && npm install && npm test && npm run build`.
4. Never commit `.env` files, API keys, database URLs or dumps of your
   environment. Use `.env.example` for new settings.
5. Open a pull request with a short description of what changed and how you
   tested it. CI runs both test suites and the frontend build.

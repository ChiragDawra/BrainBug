# BrainBug

**An AI coding coach that learns from your bugs.** Paste code you are unsure
about and BrainBug finds the bug, explains why it happens and how to fix it,
and saves it to your history. Over time it learns which mistakes *you* make
most, checks new code for those first, warns you when you repeat one, and
tracks whether you are improving.

Frontend: https://brain-bug.vercel.app

## How an analysis works

1. **Built-in checks.** Fifteen rules catch common mistakes in Python,
   JavaScript, TypeScript and Java: division by `len()`, mutable default
   arguments, bare `except`, loose `==`, off-by-one loops, `async` inside
   `forEach`, empty `catch`, string `==` in Java, endless loops, hard-coded
   secrets and more. Each finding names the line and the fix.
2. **AI review (optional).** With a Gemini key, the code, those findings and
   your three most frequent past mistakes go to Gemini, which returns a
   structured review. Without a key, or if Gemini fails, the built-in findings
   become the review, so BrainBug always works.
3. **Learning.** Real bugs are saved to your history (clean code is not). The
   dashboard works out your most common mistake, how often mistakes repeat,
   whether bugs are rising or falling fortnight to fortnight, which mistakes
   you have stopped making, and an improvement score, with advice for the
   mistake to focus on next.

## Features

- Accounts with hashed passwords and signed sessions; each user sees only
  their own history.
- **Analyze:** paste code, get the bug, root cause, how to avoid it, and a fix.
- **Dashboard:** stats, insights and bugs per day over 30 days.
- **Bug History:** filter by type and date, see the cause and fix, delete entries.
- **Analytics:** bugs by type, project and language, an activity heatmap in
  your local time, and a roadmap built from your history.

## Run it

### Docker

```bash
cp .env.example .env     # set JWT_SECRET; GEMINI_API_KEY is optional
docker-compose up -d --build
```

Frontend http://localhost:3000, API http://localhost:5001, MongoDB on 27017.

### Without Docker

Needs Node 20+ and MongoDB.

```bash
cd brainbug-backend
npm install
cat > .env <<'ENV'
MONGO_URI=mongodb://localhost:27017/brainbug
JWT_SECRET=change-me
GEMINI_API_KEY=
ENV
npm run dev              # http://localhost:5001

cd ../brainbug-frontend
npm install
npm run dev              # http://localhost:3000
```

Set `VITE_API_URL` in the frontend if the API is not at
`http://localhost:5001/api`, and add the frontend's address to the backend's
`CORS_ORIGINS`.

## API

All routes except sign-up and sign-in need `Authorization: Bearer <token>`.

| Method | Path | What it does |
|---|---|---|
| POST | `/api/auth/signup` | `{ name, email, password }` → `{ token, user }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/auth/me` | The signed-in user |
| POST | `/api/analyze` | `{ code, filePath?, language? }` → review, findings, repeat warning |
| GET | `/api/dashboard` | Stats, insights, bugs per day, recent bugs |
| GET | `/api/analytics?tzOffset=` | Distributions, heatmap, roadmap |
| GET | `/api/bug-history?type=&date=&page=` | Paged history; `date` is `today`, `week`, `month` or `year` |
| DELETE | `/api/bug-history/:id` | Delete one of your entries |
| GET | `/api/bug-types` | Your bug types, for filters |

Sign-up, sign-in and analysis are rate limited.

## Tests

```bash
cd brainbug-backend && npm test    # 34 tests: checks, insights, Gemini parsing, every API route
cd brainbug-frontend && npm test   # 4 tests: Analyze page, sign-in, route guard
```

The API tests drive the real Express app with in-memory stand-ins for the two
database models, so they need no MongoDB.

## The model folder

`brainbug-backend/Ml` holds the team's scripts and data for fine-tuning CodeT5
on the PyResBugs dataset. The app does not need it. To use a trained model,
host it (for example on a Hugging Face Inference Endpoint) and set
`HF_ENDPOINT_URL` and `HF_TOKEN`; its output is then added to each analysis.


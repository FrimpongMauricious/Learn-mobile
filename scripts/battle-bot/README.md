# Battle bot (dev only)

Plays real Battle Mode as extra players, so you can test with one phone. Each bot is a normal
user: it logs in through the backend, signs in to Firebase with a custom token, joins by code,
keeps `players/{uid}/connected` up to date, reads the battle from the Realtime Database and
answers through `POST /api/battles/{id}/answer`, exactly like the app.

It reads `EXPO_PUBLIC_API_MODE`, `EXPO_PUBLIC_BACKEND_URL` and the `EXPO_PUBLIC_FIREBASE_*` values
from `learn-mobile/.env`. These are the same public values the app ships with; the bot needs no
secrets.

- **remote** (the default, like the app): the bot uses `EXPO_PUBLIC_BACKEND_URL` as-is, with no
  localhost fallback. A sleeping free-tier backend can take about a minute to wake; the bot waits
  up to 75 s for `/api/health` before starting.
- **local**: if the backend URL in `.env` isn't reachable from your PC, it falls back to
  `http://localhost:8080`.

`--backend URL` overrides both.

## Before you start

- The backend is running with Battle Mode configured (Firebase service account set up), and
  `Learn-backend/database.rules.json` is deployed to the Realtime Database.
- `learn-mobile/.env` has all five `EXPO_PUBLIC_FIREBASE_*` values.

## Join your battle (you host on the phone)

1. On the phone: Battle → Choose a deck. Note the 5-letter code.
2. On the PC, from `learn-mobile/`:

   ```sh
   npm run bot -- K7QXM                 # one bot
   npm run bot -- K7QXM --bots 3        # three bots
   npm run bot -- K7QXM --bots 2 --min 1 --max 4   # fast answers
   ```

3. When the bots show in your lobby, tap Start on the phone.

## Let a bot host (you join from the phone)

```sh
npm run bot -- --host                      # Bot Ama hosts its own demo deck
npm run bot -- --host --bots 3 --questions 5 --seconds 10
npm run bot -- --host <deckId>             # a deck that belongs to Bot Ama (bot1@learn.dev)
```

The join code is printed on its own line. Join it from the phone. The host bot starts the battle once
every bot plus you are in, or press Enter to start it sooner.

The backend only lets the deck's owner host. So `--host` without a deck id creates (once) a
10-question "Battle bot demo deck" owned by Bot Ama, and reuses it after that. A deck from your
own account won't work with `--host <deckId>` (403).

## Options

| Option | Default | Meaning |
|---|---|---|
| `--bots N` | 1 | Bot players, 1–5 (Ama, Kojo, Esi, Yaw, Akosua). With `--host`, Bot Ama is one of them. |
| `--accuracy P` | 0.6 | The chance a bot "aims" for the right answer (see below). |
| `--min S` / `--max S` | 2 / 10 | Seconds a bot waits before answering, random per question, never past the deadline. |
| `--questions N` / `--seconds S` | backend defaults (10 / 15) | Host mode only: the battle's settings. |
| `--backend URL` | from `.env` | Use this backend instead. |

The bot can't see the correct answer before the reveal, so it picks an option at random. It still
logs whether it "aimed right", but real accuracy is about 25% with 4 options, whatever `--accuracy`
says.

## Output

One line per bot per phase, for example:

```
[Bot Ama] joined K7QXM (CPU Scheduling, 10 questions, 15s each)
[Bot Ama] Q3 answered 'Round Robin' after 4.2s
[Bot Ama] reveal Q3: correct +812 (aimed right), rank 2, score 2104
```

409s from the server are logged with its reason, e.g. "Time is up for this question". At the end
it prints the results table (rank, name, score, correct). If the host cancels, it says so and exits.

**Ctrl+C** makes every bot leave the battle (`POST /api/battles/{id}/leave`), then exits.

## Accounts

Bot *i* is `bot{i}@learn.dev`, username "Bot {Name}", with the fixed dev password in `bot.mjs`
(`BOT_PASSWORD`). Each bot logs in with `POST /api/auth/login`, and registers the account the first
time with `POST /api/auth/register` (when login returns 401). It keeps the access and refresh tokens
in memory only and sends `Authorization: Bearer <token>` on every call; when the 15-minute access
token expires mid-battle it refreshes once and retries. These are ordinary local test users; don't
create them on a shared or production backend.

Sessions are reused between runs: each bot's latest refresh token is saved to
`scripts/battle-bot/.sessions.json` (git-ignored, keyed by backend URL and bot email). On the next
run the bot calls `POST /api/auth/refresh` with it, then `GET /api/users/me`, and only logs in when
there's no saved token or the server refuses it. Because the backend rotates refresh tokens, the
file is rewritten after every refresh. Delete the file to force fresh logins.

The backend allows 10 login/register attempts per IP per 15 minutes; refreshes don't count. Only
first runs (or runs after the saved tokens expire after 30 days) use logins, so the limit rarely
matters now. If it's hit, the bot says so and exits; wait a few minutes.

## Type-check

```sh
npx tsc -p scripts/battle-bot
```

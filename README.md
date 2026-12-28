# Learn — mobile app

Expo (managed workflow) React Native client for the "Learn" AI-powered learning platform.
Users register/login, upload lecture slides, get an AI-generated quiz, and take it solo.

Built for **Expo SDK 58**, tested via **Expo Go** on a physical Android device. Real-time
Battle Mode is a later stage and is intentionally not implemented here.

## Backends

This app talks to two services that must already be running locally:

- FastAPI parser/question-generation microservice — `http://<LAN_IP>:8000` (`/parse`, `/generate-questions`)
- Spring Boot backend — `http://<LAN_IP>:8080` (auth, decks, questions, quiz attempts)

## Setup

```
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your Android device.

### API base URLs: remote or local

`EXPO_PUBLIC_API_MODE` in `.env` picks the servers:

- **remote** (the default): the deployed servers, always from `.env`. The LAN auto-detect below is
  never used.

  ```
  EXPO_PUBLIC_API_MODE=remote
  EXPO_PUBLIC_BACKEND_URL=https://learn-backend-r63z.onrender.com
  EXPO_PUBLIC_PARSER_URL=https://learn-parser.onrender.com
  ```

  The deployed parser sleeps when idle and takes up to about a minute to wake. Upload starts
  waking it as soon as the tab opens. Before parsing (and before Regenerate's generate step) the
  app waits up to 75 s for its `/health`, showing "Waking up the question service…" after 3 s.

- **local**: your own servers on your dev PC, auto-detected as described below.

Metro logs the mode and URLs once at startup, e.g.
`[api] mode=remote backend=https://learn-backend-r63z.onrender.com parser=https://learn-parser.onrender.com`.

#### Local mode (auto-detected in development)

With `EXPO_PUBLIC_API_MODE=local`, the app works out the API URLs by itself in development. Expo Go already knows your dev
machine's LAN address, because that's where it loads the app from (Expo's `hostUri`, e.g.
`192.168.1.23:8081`). The app takes that host, drops the port and uses:

- backend: `http://<host>:8080`
- parser: `http://<host>:8000`

So when your network changes, just restart `npx expo start` and rescan; there's nothing to edit.
Metro logs the URLs it picked once at startup:

```
[api] mode=local backend=http://192.168.1.23:8080 parser=http://192.168.1.23:8000
```

Auto-detection is used only when the host is a private LAN IPv4 address (`10.x.x.x`,
`172.16.x.x`–`172.31.x.x`, `192.168.x.x`) or a local hostname such as `my-pc` or `my-pc.local`.
Otherwise the app falls back to the `EXPO_PUBLIC_*` values in `.env`.

#### When local mode still needs the URLs in `.env`

In local mode the URLs in `.env` are only used for:

- **Production builds** — they always use `EXPO_PUBLIC_*` and fail at startup if either is missing.
- **Tunnel mode** (`npx expo start --tunnel`) — the host is then a `*.exp.direct` tunnel address,
  which can't be used to reach your backends.

In those cases:

```
cp .env.example .env
```

and set both URLs (for local servers, use your machine's LAN IP, see below):

```
EXPO_PUBLIC_API_MODE=local
EXPO_PUBLIC_PARSER_URL=http://192.168.1.23:8000
EXPO_PUBLIC_BACKEND_URL=http://192.168.1.23:8080
```

## Finding your LAN IP

Expo Go on a physical device cannot reach `localhost` / `127.0.0.1` on your dev machine — that
address means "this phone" from the phone's point of view, not your PC. Both API base URLs must
point at your dev machine's LAN IP instead. Auto-detection (above) handles this in development;
you only need the steps below if you're filling in `.env`.

On Windows, open PowerShell and run:

```
ipconfig
```

Look for the "IPv4 Address" under your active adapter (Wi-Fi or Ethernet), e.g.:

```
Wireless LAN adapter Wi-Fi:
   IPv4 Address. . . . . . . . . . . : 192.168.1.23
```

Use that address in `.env`, e.g. `http://192.168.1.23:8000` and `http://192.168.1.23:8080`.

Two things commonly trip this up:

1. **Windows Firewall** may block inbound connections to ports 8000 and 8080. If the phone can't
   reach the backends, allow inbound TCP on those ports for your network profile (Windows
   Defender Firewall → Advanced settings → Inbound Rules → New Rule → Port).
2. **Same network required** — the phone and the dev machine must be connected to the same Wi-Fi
   network (not a guest network, not mobile data).

## Project structure

```
src/
  screens/       Login, Register, Library, DeckDetail, Upload, Quiz, QuizResult, Profile
  navigation/    AppNavigator (auth stack + tabs stack), route param types
  api/           config.ts (base URLs), parserApi.ts, backendApi.ts — axios instances + interceptors
  context/       AuthContext.tsx
  types/         shared TypeScript types
  theme/         colors.ts, spacing.ts
  components/    Button, TextField, Card, LoadingOverlay, ErrorBanner, EmptyState, DifficultyBadge
```

## Notes

- Managed workflow only — no `expo prebuild`, no `ios/`/`android/` folders.
- The project's Expo SDK (58) must match the Expo Go version installed on the test device. Expo Go
  auto-updates from the Play Store, so upgrade the project when Expo Go moves to a new SDK.
- User identity (`userId`) is persisted in plain AsyncStorage. This is fine for now since no JWT
  is involved yet — revisit with `expo-secure-store` once real token-based auth lands.

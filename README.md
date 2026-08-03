# Learn — mobile app

Expo (managed workflow) React Native client for the "Learn" AI-powered learning platform.
Users register/login, upload lecture slides, get an AI-generated quiz, and take it solo.

Built for **Expo SDK 54**, tested via **Expo Go** on a physical Android device. Real-time
Battle Mode is a later stage and is intentionally not implemented here.

## Backends

This app talks to two services that must already be running locally:

- FastAPI parser/question-generation microservice — `http://<LAN_IP>:8000` (`/parse`, `/generate-questions`)
- Spring Boot backend — `http://<LAN_IP>:8080` (auth, decks, questions, quiz attempts)

## Setup

```
npm install
cp .env.example .env
```

Edit `.env` and fill in your machine's LAN IP (see below) for both URLs:

```
EXPO_PUBLIC_PARSER_URL=http://192.168.1.23:8000
EXPO_PUBLIC_BACKEND_URL=http://192.168.1.23:8080
```

Then start the dev server:

```
npx expo start
```

Scan the QR code with **Expo Go** on your Android device.

## Finding your LAN IP

Expo Go on a physical device cannot reach `localhost` / `127.0.0.1` on your dev machine — that
address means "this phone" from the phone's point of view, not your PC. Both API base URLs must
point at your dev machine's LAN IP instead.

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
  api/           parserApi.ts, backendApi.ts — axios instances + interceptors
  context/       AuthContext.tsx
  types/         shared TypeScript types
  theme/         colors.ts, spacing.ts
  components/    Button, TextField, Card, LoadingOverlay, ErrorBanner, EmptyState, DifficultyBadge
```

## Notes

- Managed workflow only — no `expo prebuild`, no `ios/`/`android/` folders.
- `expo` is pinned to `~54.0.0` to match Expo Go SDK 54. Do not upgrade without updating the
  Expo Go client on the test device to match.
- User identity (`userId`) is persisted in plain AsyncStorage. This is fine for now since no JWT
  is involved yet — revisit with `expo-secure-store` once real token-based auth lands.

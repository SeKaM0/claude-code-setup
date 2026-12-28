---
name: dev-env
description: Set up, start and fix the local development environment - prerequisites on Windows, macOS and Linux, `pnpm run doctor`, env files, `pnpm stack:up`, Expo on a phone, resetting the database. Use when starting the project on a new machine, when the stack does not start, when the phone cannot reach the API, when the database needs a reset, or for Windows specifics.
---

# Local development environment

Run everything from the repo root.

## 1. Check the machine

```bash
pnpm run doctor
```

One line per item: `ok`, `missing` or `warning`, each with a one-line fix. It
checks Node (>= 22), pnpm, uv, git, the Docker CLI, whether the Docker daemon
answers, `docker compose` v2, ports 5432 (or `POSTGRES_PORT`), 8000 and 8081,
both `.env` files, `EXPO_PUBLIC_API_URL`, `node_modules` and `apps/api/.venv`.
It exits 1 while a required item is missing; warnings do not fail. Fix the
`missing` lines first, then run it again. Without pnpm yet, run it as
`node scripts/doctor.mjs`.

## 2. Install and configure

```bash
pnpm install
cd apps/api && uv sync && cd ../..
cp apps/api/.env.example apps/api/.env          # Windows: copy apps\api\.env.example apps\api\.env
cp apps/mobile/.env.example apps/mobile/.env    # Windows: copy apps\mobile\.env.example apps\mobile\.env
```

`.env` files are git-ignored and never committed; only `.env.example` is.

- `apps/api/.env`: `ENVIRONMENT` must be one of `local`, `test`, `staging`,
  `production`, and it **defaults to `production`** when unset. Keep `local`
  for development.
- `apps/mobile/.env`: `EXPO_PUBLIC_API_URL`. `localhost` works only for a
  simulator or emulator on this computer. For a phone, use the computer's LAN
  address, which `pnpm run doctor` prints, e.g. `http://192.168.1.10:8000`.
  Restart `pnpm mobile` after changing it: Expo reads it at bundle time.
- Photos (S3-1): RustFS (S3-compatible) runs in docker-compose as `storage` on ports 9000 (S3 API) and 9001 (console,
  local credentials are in `infra/docker-compose.yml`); the API makes the bucket at start. The phone uploads straight to
  it, so the URLs the API signs must carry an address the phone reaches:
  `STORAGE_PUBLIC_URL=http://<LAN IP>:9000 pnpm stack:up` (`apps/api/.env` for `pnpm api:dev`).
  With `localhost` photos work only in the browser on this computer.

## 3. Start the stack

```bash
pnpm stack:up            # PostgreSQL + API in Docker, migrations applied, waits until healthy
```

Check: `http://localhost:8000/v1/health` answers, API docs at `/docs`.

Port 5432 taken by another PostgreSQL? Use another host port:

```bash
POSTGRES_PORT=5433 pnpm stack:up                    # macOS, Linux, Git Bash
$env:POSTGRES_PORT='5433'; pnpm.cmd stack:up        # PowerShell
```

The API container always reaches the database as `postgres:5432` inside the
compose network, so only the host port changes. If you run the API outside
Docker (`pnpm db:up`, `pnpm api:migrate`, `pnpm api:dev`), put the same port in
`DATABASE_URL` in `apps/api/.env`.

Logs: `pnpm stack:logs` follows the API log. Stop: `pnpm stack:down`.

## 4. Start the app

```bash
pnpm mobile              # Expo dev server on 8081
```

- Open it in **Expo Go** by scanning the QR code. The phone and the computer
  must be on the same network. Firebase sign-in uses the JS SDK, so Expo Go
  keeps working; a development build is needed only before the pilot.

Development sign-in: the buttons "Як клієнт" / "Як тренер" on the welcome
screen appear in a development bundle and work only when the API runs with
`ENVIRONMENT=local` and **`FIREBASE_PROJECT_ID` empty**.
Anywhere else the API rejects `dev:` tokens with 401.

## 4a. Real sign-in with email and password

1. `apps/mobile/.env`: the `EXPO_PUBLIC_FIREBASE_*` values from `.env.example`
   are the project's public web config; nothing to change.
2. `apps/api/.env`: `FIREBASE_PROJECT_ID=<your-firebase-project-id>`. This turns
   development sign-in off; empty it again to get the dev buttons back.
3. In the app: Зареєструватись with an email and a password, open the confirmation
   email (on any device), tap the link, then "Продовжити" in the app. Works in Expo Go
   and on Expo web alike: no deep link is involved.
4. Each confirmation or reset email counts against the Firebase quota (5 a day on Spark).
   Sign in with an existing account instead of signing up again.

## 5. Reset the database

Deletes all local data. Only this project's volume, nothing else:

```bash
pnpm stack:down
docker volume rm fitness-coach_pgdata    # compose project `fitness-coach`, volume `pgdata` in infra/docker-compose.yml
pnpm stack:up                            # recreates the database and applies migrations
```

Check the name first with `docker volume ls --filter name=fitness-coach_`.
Never run `docker system prune` or remove volumes of other projects.

## 6. Phone cannot reach the API

In order:

1. `EXPO_PUBLIC_API_URL` is the LAN address, not `localhost` (`pnpm run doctor`
   warns). Restart `pnpm mobile` after the change.
2. Phone and computer are on the same Wi-Fi, and it is not a guest network with
   client isolation.
3. Open `http://<LAN IP>:8000/v1/health` in the phone's browser. If that fails,
   it is the firewall (see Gotchas), not the app.
4. Expo cannot connect at all: try `pnpm mobile -- --tunnel`, or check that
   port 8081 is free (`pnpm run doctor`).
5. A photo never finishes uploading: `STORAGE_PUBLIC_URL` is not the LAN address, or the
   firewall blocks port 9000. Open `http://<LAN IP>:9000/health` on the phone.

## Gotchas

- **`pnpm doctor` without `run` is pnpm's own built-in command**, which
  shadows the project script and prints nothing useful. Always
  `pnpm run doctor` (PowerShell: `pnpm.cmd run doctor`).
- **Windows PowerShell execution policy blocks `pnpm`** ("running scripts is
  disabled on this system"): call `pnpm.cmd` instead, e.g. `pnpm.cmd install`,
  or use Command Prompt / Git Bash.
- **`corepack enable` needs an administrator shell on Windows.** Without admin,
  install pnpm with `npm install -g pnpm@10.28.0` (the version in
  `packageManager`).
- **Port 5432 taken by another project's PostgreSQL**: `stack:up` fails with
  "port is already allocated". Do not stop the other project's container; use
  `POSTGRES_PORT=5433`.
- **Docker Desktop not running**: `docker compose` fails with "cannot connect
  to the Docker daemon" / "pipe ... dockerDesktopLinuxEngine". Start Docker
  Desktop and wait until it says running; `pnpm run doctor` shows the daemon line.
- **Windows Firewall** blocks the phone: allow inbound TCP 8000 (API) and 8081
  (Expo) on **private** networks, and make sure the Wi-Fi profile is Private,
  not Public.
- **`npx expo install` needs `api.expo.dev`** to pick SDK-compatible versions.
  In a restricted network, pin the version from
  `node_modules/expo/bundledNativeModules.json` and add it with
  `pnpm --filter mobile add <pkg>@<version>`; run `npx expo install --fix` once
  the network allows it.
- **Docker Hub rate limits** ("toomanyrequests") on `postgres:17` or the
  Python base image: pull through the mirror and tag it, e.g.
  `docker pull mirror.gcr.io/library/postgres:17` then
  `docker tag mirror.gcr.io/library/postgres:17 postgres:17`.
- **`ENVIRONMENT` defaults to `production`**: without it in `apps/api/.env`,
  `pnpm api:dev` runs as production and development sign-in is off. Any value
  other than `local`, `test`, `staging`, `production` stops the API at start-up.
  `pnpm stack:up` sets `ENVIRONMENT=local` itself in `infra/docker-compose.yml`.

- The Spark plan sends **5 sign-in emails a day** for the whole project. After
  that the app shows the daily-limit message; use dev sign-in for the rest of the day.
- The link opened on another device or after reinstalling asks for the email
  again: the address is kept only on the device that requested the link.
- Expo started with `CI=1` does not watch files: after an edit, restart it (`--clear`) before
  testing in the browser, or you test the old bundle.
- While the built-in browser pane is hidden, the page runs as a background page and CSS
  animations never start: Reanimated `entering` rows on web stay `visibility: hidden`. Judge
  motion only with the pane shown; a row that is missing there is not proof of a bug.
- The built-in browser pane answers `window.confirm()` with Cancel and shows no dialog, so
  `lib/confirm.ts` flows (delete a meal) cannot be finished there; do that step through the API
  or on the phone.
- Close the built-in browser's tab on localhost:8081 after a web test: a tab left open keeps
  Metro rendering web pages, and Metro ran out of its 8 GB heap overnight because of it.
- Since S7-2 every user, dev ones included, meets the consent screen after sign-in until they
  accept the current terms version: in browser scripts tick «Погоджуюсь з умовами…» and press
  «Прийняти» before expecting the app tabs.
- `minio/minio` no longer pulls (MinIO stopped publishing images; Docker Hub answers
  "repository does not exist"). The local storage is `rustfs/rustfs`, pinned to a version;
  bump the tag on purpose, never to `latest`.

# e-Accountant

Double-entry bookkeeping app (React + Vite + Express) with receipt scanning via Gemini,
installable as a PWA and buildable as an Android app (Capacitor/TWA).

Sign-in uses **Firebase Authentication** (email + password). In the Firebase console, enable
*Authentication → Sign-in method → Email/Password* and add your site's domain (e.g.
`yourname.github.io`) under *Authentication → Settings → Authorized domains*.

All bookkeeping data is stored **on the device** (browser `localStorage`). There is no
cloud sync, so **export backups regularly** (Settings → Backup). Clearing browser data
or uninstalling the app deletes the books.

## Requirements
- Node.js 20+ (22 recommended)

## Setup
```bash
npm install
cp .env.example .env      # then fill in GEMINI_API_KEY etc.
npm run dev               # http://localhost:3000
```

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Express + Vite dev server |
| `npm run build` | Type-check and build the web app to `dist/` |
| `npm start` | Production server (requires `npm run build` first) |
| `npm run build:mobile` | Mobile-only bundle to `dist-mobile/` |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | Unit tests (`scripts/*.test.ts`) |

## Environment variables
See `.env.example`. Key ones:
- `GEMINI_API_KEY` – required for AI receipt scanning (server side only).
- `GEMINI_MODEL` – model name; change here if Google retires/renames it.
- `APP_PUBLIC_URL` – public URL used when generating the Android TWA/APK kit.
- `AI_RATE_LIMIT_PER_MIN`, `AI_DAILY_LIMIT`, `ALLOWED_ORIGINS` – protect the AI endpoint.

## Security notes
- Passwords and PINs are hashed with salted PBKDF2-SHA256 (210k iterations); older
  hashes are upgraded automatically on next sign-in.
- Repeated wrong passwords/PINs trigger a temporary lockout.
- The login and screen lock protect against casual access only. Data in `localStorage`
  is **not encrypted**, so someone with full access to the device/browser profile can
  still read it. Use device encryption and a device passcode.

## Releasing the Android app
Push a tag like `v1.0.1` (or run the workflow manually). Requires the GitHub secrets
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`. Host the resulting APK on GitHub Releases and set `VITE_APK_URL`
rather than committing binaries to the repo.

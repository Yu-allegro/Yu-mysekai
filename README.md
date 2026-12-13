# Yu-mysekai

A multi-platform client shell & visualizer for MySekai harvest maps, furniture blueprints, and character talks. **Bring your own feed.**

---

## Notice & Disclaimer

- **Study & Reference Only**: This repository is published strictly for personal study, frontend engineering reference, and offline visualization. It is **not** a turnkey service, hosted backend, or plug-and-play consumer tool.
- **Client Only / No Data Source Included**: This repository contains only the client interface and static helper scripts. No external endpoints, credentials, or player data feeds are included or supported. *If you already have a compatible JSON feed, you know what to do. If not, this repository is not for you.*
- **No Affiliation / IP Rights**: Not affiliated with, endorsed by, or connected to SEGA, Colorful Palette, Crypton Future Media, or Nuverse. All game titles, character names, map artwork, item icons, and master metadata belong exclusively to their respective copyright holders.
- **As-Is / Assumption of Risk**: Provided **"AS IS"**, without warranty of any kind, express or implied. You are solely responsible for ensuring your usage complies with applicable local laws, platform policies, and relevant Terms of Service. Commercial redistribution, game-asset redistribution, and abusive automation are strictly disclaimed.

---

## What Is Here

| Path | Role |
| :--- | :--- |
| `app/src/` | React 19 + TypeScript + Tailwind CSS 4 web client (maps, blueprints, talks, sync & theme views) |
| `app/electron/` | Electron desktop shell (local encrypted preference storage, desktop OTA & optional upload client) |
| `app/android/` | Capacitor 7 Android wrapper + `.github/workflows/build-android-apk.yml` CI build |
| `prepare-master.js` / `dl_icons.js` | Public master-data & icon sync scripts (with multi-mirror fallback) |
| `scripts/build-ota.mjs` | Lightweight web-bundle packer & manifest generator |
| `serve-public.js` | Minimal local static preview server |

---

## Expected Feed (Bring Your Own)

The client consumes read-only JSON/binary endpoints from a user-configured origin (optionally protected by HTTP Basic auth):

- `GET /mysekai-state.json` — Normalized player snapshot containing `updatedResources` (`userMysekaiHarvestMaps`, fixtures, character talks, and `now` epoch ms).
- `GET /suite-latest.bin` *(optional)* — Raw payload pass-through when forwarding to a user-configured third-party toolbox upload code.
- `GET /manifest.json` *(optional)* — Hot web-bundle descriptor (`version`, `masterVersion`, `bundleUrl`, `sha256`) for lightweight client updates.

---

## Build & Verify

```bash
# Install app dependencies
npm --prefix app ci

# Choose one verification level from the repository root
npm test              # UI copy guard and all unit tests, no build
npm run verify:fast   # Also type-check and build the web bundle (CI)

# Full checks add Chrome E2E with simulated data on a temporary local port.
# Set CHROME_PATH if the Chrome executable is in a non-standard location.
npm ci
npm run verify

# Optional: build Windows installer (Electron) or sync public master metadata
npm --prefix app run build:win
npm run sync-master
```

---

## Credits & License

- Public master-data & talk schema references: `kotori8823/sekai-sc-master-db`, `StarMoe-org/moesekai-masterdata-cn`, `Team-Haruki/haruki-sekai-sc-master`, `ci-ke/pjsk-mysekai-talk`.
- Original source code in this repository is licensed under the [MIT License](LICENSE), excluding third-party game assets and metadata.

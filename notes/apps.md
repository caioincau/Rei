# The apps

`desktop/` packs the built site into a Windows installer and a Mac app with Electron, `android/` packs it into an Android app. They are made the same way as those of the other three games (`Eva`, `Eva2`, `Secret of Evangelion`), and so is their updater. Each holds everything in `dist/` but `_headers` and `404.html`, and plays without a connection.

The apps add `AyanamiRaisingProjectApp/<version>` to the browser's name. The page then starts the game at once instead of showing the front page (`inApp` in `web/js/front.js`).

## Build

```sh
python3 tools/build_web.py                    # dist/, which all three apps are packed from
cd desktop && npm ci
npm run build:win                             # release/AyanamiRaisingProject-Setup.exe, its .blockmap and latest.yml
npm run build:mac                             # release/AyanamiRaisingProject.dmg
cd ../android && ./gradlew assembleRelease    # app/build/outputs/apk/release/AyanamiRaisingProject.apk
```

- **Version:** `version` in `desktop/package.json` is that of all three apps.
- **Icons:** `npm run icon` draws them from `desktop/icon/rei.png`, the page's tab icon at eight times its size. Both desktop builds run it first. Run it by hand before the first Android build.
- **After a change of the game:** a new site does not reach the apps. They need a release of their own.

## Release

1. Raise the version and build all three.
2. Make a GitHub release of `waifwu/Rei` tagged `v<version>`, as the latest one and not as a draft or a pre-release, with these five files: `AyanamiRaisingProject-Setup.exe`, `AyanamiRaisingProject-Setup.exe.blockmap`, `latest.yml`, `AyanamiRaisingProject.dmg`, `AyanamiRaisingProject.apk`.
3. Then put the site online. Its Downloads section links to the newest release's files by these names, so the names never change.

**The repository has to stay public** (it is since December 22, 2026): an installed app asks GitHub without signing in, and a private repository answers 404. The address is in `desktop/main.mjs` (`REPO_URL`), `desktop/electron-builder.yml` (`publish`), `MainActivity.java` (`RELEASES`) and `web/index.html`.

**Keep the older releases:** an app that updates on Windows reads the list of its own version's parts from the release it came from, and then only downloads what changed.

## Updates

| App | Asks GitHub | What the player does |
|---|---|---|
| Windows | 5 seconds after the start and every 6 hours | Nothing: it downloads behind the game and installs when the game is closed. Help > Restart to Install does it at once |
| Mac | the same | Gets a notice. Help > Download Version … opens the new disk image in the browser. An app without Apple's signature cannot replace itself |
| Android | at most once a day | Gets a question, downloads the file and opens it. It installs over the old one |

Help > Check for Updates asks at once and answers in a window. What the updater did is in `updater.log` beside the saved games.

**A day that is not saved:** this game does not save by itself, and its page asks before it is closed. A browser does that by itself, Electron only stays open without a word. So the app asks (`askToLeave` in `desktop/main.mjs`), and an update closes the game this way first and starts the installer only after that (`leave`).

## Never change

- **Addresses:** the desktop apps serve the page at `rei://app/`, the Android app at `https://appassets.androidplatform.net/`. A browser keeps saved games by address.
- **Ids:** `date.ayanami.rei` and the name `Ayanami Raising Project`, after which the folder with the saved games is called.
- **The Android key:** `android/release.keystore`, named with its password in `android/keystore.properties`. Git ignores both, so they are only on this computer. **Keep a copy of both somewhere else:** without them no installed app can be updated again. `apksigner verify --print-certs` has to show the SHA-256 digest `c97d7b30d039354626950a0bd9aa268168ef32314ef8345552dca6cd0eb39678`.

## What Android does differently

- **Full screen:** the app always fills the screen, so the page has no such setting there.
- **Back** does what Escape does. Where that is nothing, as on the title, the app steps aside.
- **Saved games to a file:** a page in an app cannot download what it made itself. The app asks for a place and writes the file (`saveFile` in `MainActivity.java`).

## Try an app from its folder

`npm start` in `desktop/` serves `dist/` directly. `REI_UPDATE_FEED=<address>` points the update check at a test feed, `REI_DRIVE=<script>` runs a script that drives the window, and `REI_UNSEEN=1` keeps the window off the screen. Add `--user-data-dir=<folder>` to leave the installed app's saved games alone.

On Windows the updater also wants a `dev-app-update.yml` in the folder it runs from: a copy of `release/win-unpacked/resources/app-update.yml`.

## Checked on December 22, 2026

- **Mac:** the packed code, off the screen: starts at once in the game, exports the saved games, asks before a day is lost, finds a newer version in a test feed. The packed app's own window was not opened.
- **Windows:** the installer holds the same 13,549 files as the build. The updater ran on the Mac with the platform set to Windows: it downloads and checks the file, closes the game first and then starts the installer. **The installer itself never ran:** the Wine on this Mac ends it with code 2, and the released one of Secret of Evangelion too.
- **Android 15, emulator:** start, sound, export, import, the keyboard on the name screen, Back, Home, an update over the older version with the saved games kept, the question about a newer version. The signed file starts.
- **Not checked:** a real Windows computer and a real phone, and an update from GitHub itself, since `Rei` has no release yet.

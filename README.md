# Plainify Desktop — Automatic Clipboard Cleaner

Plainify is a Windows desktop app that runs in the system tray and monitors the clipboard. When it detects rich-text clipboard data (HTML/RTF), it replaces the clipboard contents with plain text. You then paste normally with `Ctrl + V`.

## What it does
- Runs in the Windows background and system tray.
- Monitors clipboard changes.
- Detects rich-text formats (HTML/RTF).
- Replaces rich clipboard contents with plain text.
- Keeps normal plain-text copies untouched.
- Starts with Windows after it is installed.
- Tray menu can pause/resume monitoring or exit.
- App window can be hidden; closing the window keeps the background process running.

## Requirements
- Windows 10 or 11
- Node.js LTS (https://nodejs.org/)
- Internet connection for first-time npm dependency installation/build

## Run from source
1. Extract the ZIP.
2. Open the `plainify-auto-desktop` folder.
3. Click the File Explorer address bar, type `cmd`, press Enter.
4. Run:
   ```bash
   npm install
   npm start
   ```

## Build the Windows installer
```bash
npm run dist
```
Find the installer in `dist/`.

## Important behaviour and limitations
- Clipboard monitoring is implemented by polling Electron's clipboard formats and content every 350 ms. A copied rich-text item is converted to text-only clipboard data.
- Windows apps vary in which clipboard formats they publish. This implementation handles common HTML and RTF clipboard formats and uses the clipboard's plain-text representation where available.
- The app only rewrites clipboard entries that expose rich-text formats. Ordinary plain-text clipboard entries are not modified.
- It cannot retroactively remove formatting from text already pasted into an application.
- If another app changes the clipboard repeatedly, that app and Plainify may race. Some protected/remote desktop applications may restrict clipboard access.
- Clipboard contents are sensitive. This app processes them locally and does not send them over the network or save copied text to disk.
- This is not a signed installer. Windows SmartScreen may show an unfamiliar-app warning for a locally built installer.

## Project structure
```text
plainify-auto-desktop/
├── package.json
├── README.md
└── src/
    ├── main.js
    ├── preload.js
    ├── index.html
    ├── renderer.js
    └── styles.css
```

## Convenience scripts
- Double-click `RUN-PLAINIFY.bat` to install dependencies (first run) and launch the app.
- Double-click `BUILD-WINDOWS-INSTALLER.bat` to create the Windows installer in `dist/`.

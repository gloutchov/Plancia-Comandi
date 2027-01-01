# User manual — Plancia Comandi

This manual describes Plancia Comandi **0.6.2** in development (Electron 45.8.2 and Fit 0.11), a desktop app for using multiple real terminals and following their activity. The app is in early development; the limitations listed here describe current behavior. The complete Italian version is [ISTRUZIONI.md](ISTRUZIONI.md).

C14 adds quoting specific to fish sessions; the personal test and 17 native fish 4.9.3 comparisons passed. Release [0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6) with Electron 45.3.2 is published with unsigned Windows x64 installer/portable and macOS ARM64 DMG/ZIP packages and SHA-256. C13 fixes PowerShell quoting for paths containing Unicode apostrophes. The required native comparison passed on Windows PowerShell 5.1.26100.33648 and PowerShell 7.6.9, 46 cases per engine; controls and the settings format are unchanged.

**Contents**

- [1. Requirements](#1-requirements)
- [2. Installation](#2-installation)
- [3. First start](#3-first-start)
  - [3.1 Project profiles on macOS](#31-project-profiles-on-macos)
- [4. Sessions and views](#4-sessions-and-views)
- [5. Status and alerts](#5-status-and-alerts)
- [6. Configuration](#6-configuration)
- [7. Keyboard, clipboard and links](#7-keyboard-clipboard-and-links)
- [8. Practical examples](#8-practical-examples)
  - [8.1 Edit a GitHub project in a sandbox](#81-edit-a-github-project-in-a-sandbox)
- [9. Troubleshooting](#9-troubleshooting)
- [10. Updating and removal](#10-updating-and-removal)
- [11. Security and limitations](#11-security-and-limitations)
- [12. Development and distribution](#12-development-and-distribution)

## 1. Requirements

You need a desktop computer running macOS, Windows or Linux with an available shell. Minimum window size is 860 × 560. These are target platforms, not a compatibility certification for every OS version. Configured packages are DMG/ZIP for macOS, NSIS/portable x64 for Windows and AppImage/DEB for Linux; real distribution checks still need to be completed.

Running source requires Git, Node.js with npm and access to the public repository. On Windows, compiling is not required and administrator rights are not required: `node-pty` 1.1.0 includes N-API prebuilds for win32-x64 and win32-arm64. On macOS compilation is only the fallback: postinstall checks the N-API prebuild in development Electron and prepares its helper. Linux keeps compilation because node-pty 1.1.0 has no Linux prebuild. This documentation's local checks use Node.js 24. Electron 45.8.2 requires at least Node.js 22.12; the current toolchain requires Node.js 22.22.2+ on the 22.x line, 24.15.0+ on the 24.x line, or 26+. Electron does not need a separate installation: dependencies download it. CLIs you want to run in terminals, including AI tools, must be installed and authenticated separately.

## 2. Installation

For each platform, the landing page offers the newest available stable release with both packages and their checksum file. If the latest release is for macOS only, the Windows links still point to the previous Windows release. When metadata is unavailable or JavaScript is disabled, affected links open the [release list](https://github.com/gloutchov/Plancia-Comandi/releases). The site reads only public GitHub metadata, without an account, credentials, or terminal contents. Preview uses `vite.site.config.ts`, separate from the Electron configuration.


### 2.1 Install the required software

1. Install **Git** from its [official website](https://git-scm.com/downloads), choosing your OS and following the installer. On Windows you can also install Git Bash. Open a new terminal and check `git --version`.
2. Install **Node.js 22.22.2+ on the 22.x line, 24.15.0+ on the 24.x line, or 26+**, with npm, from its [official website](https://nodejs.org/en/download), choosing the OS and architecture. These are the toolchain requirements; Electron 45.8.2 requires at least Node.js 22.12. Local checks use Node.js 24. Reopen the terminal and check `node --version` and `npm --version`. npm is included in a normal Node.js installation.
3. Prepare native tools only where compilation is still required. On Windows x64 or arm64, compiling is not required and administrator rights are not required: do not install Python or the C++ Build Tools, and `npm ci` does not rebuild `node-pty`. On macOS, Xcode development tools are needed only if the prebuild is missing, incompatible or cannot be prepared. Linux needs Python, `make` and a C++ compiler, because `node-pty` 1.1.0 does not include a Linux prebuild. A compiler is not required to use an already built package.
4. If you want an optional shell, install it with its own installer and restart Plancia Comandi. Windows detection looks for PowerShell 7 in `PATH` and Git Bash in standard Git directories. Windows PowerShell is the initial choice; macOS/Linux use the login shell.
5. To use an AI CLI, first complete its installation and sign-in in your normal system terminal. Plancia Comandi does not include the CLI, configure its account or manage its credentials.

To prepare native tools:

- **Windows:** do not install Python, the C++ Build Tools or the Spectre libraries. Git and Node.js with npm are enough: compiling is not required and administrator rights are not required. `npm ci` downloads Electron and uses the `node-pty` prebuilds in `prebuilds/win32-x64` or `win32-arm64` (`pty.node`, `conpty.node`, `conpty_console_list.node`). Then run `npm test`, `npm run build` and `npm run dev` from the project folder. To build the Windows x64 packages, prepare the native helper as shown in the [Windows workflow](.github/workflows/package-windows.yml), then run `node scripts/package-windows.mjs` after the build. `release/` contains the NSIS installer `PlanciaComandi-win-0.6.2-x64-setup.exe`, the portable executable `PlanciaComandi-win-0.6.2-x64-portable.exe` and the unpacked app in `win-unpacked/`.
- **macOS:** try `npm ci` first. When the prebuild for the current architecture loads in development Electron, installation prepares execution permission for that `spawn-helper` only and skips rebuilding. This path needs no Xcode or administrator rights. Missing files, incompatibility or permission failures retain the development-tools fallback: install the required tools from [Apple’s Xcode page](https://developer.apple.com/xcode/resources/) and repeat `npm ci`, or use `npm run rebuild` to force compilation. The check opens neither the app nor a personal shell.
- **Linux:** `node-pty` 1.1.0 has no Linux prebuild. On Debian and Ubuntu install `build-essential` and `python3`, then follow [Build and run on Linux](#24-build-and-run-on-linux). It has not been tested in person on Linux.

### 2.2 Get and start Plancia Comandi

With a GitHub account authorized for the repository:

```bash
git clone https://github.com/gloutchov/Plancia-Comandi.git
cd Plancia-Comandi
npm ci
npm run dev
```

If you already have a checkout, open a terminal in its folder without cloning another copy. `npm ci` installs the lockfile versions. On Windows it does not rebuild `node-pty`; on macOS it checks the prebuild in Electron and prepares its helper, rebuilding only as fallback; on Linux it rebuilds for Electron. In every case it downloads the Electron binary and needs network access. Wait for it to finish before starting the app.

The desktop window opens. Vite also serves `http://127.0.0.1:47231/`, but the browser page cannot open terminals: use the Electron window. To stop the development environment, quit the app and interrupt the command in the terminal that started it.

### 2.3 Prebuilt packages

Release **0.6.1** provides a DMG and ZIP for Apple Silicon macOS. Release **0.5.1** provides an NSIS installer and portable executable for Windows x64 and includes **Project-only writes** on Windows 11. Both releases include an SHA-256 manifest. Linux AppImage and DEB remain targets for building from source. The portable runs without an installer. Preferences stay in the app data folder.

After verifying the file for your OS and architecture, follow release notes: on macOS open the DMG and copy the app to Applications, or extract the app from the ZIP; on Windows run the installer and choose a folder, or use the portable executable; on Linux open the DEB with the package manager, or grant execution permission to the AppImage through file properties and launch it. Windows installer and portable packages were tested on the GitHub runner, DMG and ZIP on macOS ARM64 with isolated profiles; Linux procedures remain unverified.

Distribution is expected to be unsigned. Gatekeeper and SmartScreen may display warnings. Verify origin and checksum before following the OS opening procedure; do not disable global protections. Signing, notarization and automatic updates are not configured.

In the published 0.3.13 packages, the app is **Plancia Comandi.app** on macOS and **Plancia Comandi.exe** in the Windows folder. Archive names `PlanciaComandi-…` stay without spaces. The Windows window uses the packaged official ICO; the embedded EXE icon and application identifier are preserved. Native Windows visual confirmation (window, taskbar and Alt+Tab) is explicitly deferred and listed as a limit in the release notes.

In **release 0.3.19**, the Windows window also assigns an identity and icon to its taskbar button. The official ICO is available as a file outside the app archive so Windows can read it. The 0.3.19 installer and portable are published with verified SHA-256; native properties and icons were compared with the official ICO without modifying personal installations or shortcuts. On a PC where Explorer associated the previous identity with Electron, the button can still show the old logo with the correct ICO.

In **release 0.3.20**, Windows uses `it.plancia.comandi.Desktop` for the installed and portable app, and `it.plancia.comandi.Dev` during development. The new identity lets Explorer associate the button with the app even where the old ID remained associated with Electron. The installer retains its upgrade GUID and preferences. A button pinned with the old ID may need to be unpinned and pinned again after the update.

**Updating to the 0.3.13 names:** quit the app. On macOS, if you have `plancia-comandi.app`, rename it **Plancia Comandi.app** in the same folder before copying the new app there and choosing replacement: avoid keeping two bundles side by side. On Windows use the new installer in the existing folder; the NSIS identifier stays the same. A manually created or pinned shortcut may still target the old EXE: check its target and recreate it from the new installation if needed, without resetting system caches. The portable does not manage shortcuts. `settings.json` stays in the **Plancia Comandi** data folder, preserving language and theme. Do not delete that folder to change the app name.

### 2.4 Build and run on Linux

It has not been tested in person on Linux.

1. Install **Git** and **Node.js 22.22.2+ on the 22.x line, 24.15.0+ on the 24.x line, or 26+**, with npm, as in steps 1 and 2 of this chapter. Electron 45.8.2 does not install on an older Node.js. The checks described in these documents use Node.js 24.
2. Install the tools that compile `node-pty`. The `node-pty` 1.1.0 README asks for `make`, `python` and `build-essential`. On Debian and Ubuntu, `build-essential` already includes `make`, `gcc` and `g++`. The Python package to install is `python3`: node-gyp uses it for the rebuild that `npm ci` runs, because there is no Linux prebuild.

```bash
sudo apt-get update
sudo apt-get install -y build-essential python3
```

On another distribution, install the equivalents of `build-essential` and `python3`.

3. Get the sources from the public repository if you do not have them yet and, from the project folder, install, test, build and start:

```bash
git clone https://github.com/gloutchov/Plancia-Comandi.git
cd Plancia-Comandi
npm ci
npm test
npm run build
npm run dev
```

If the checkout already exists, do not clone it again: run the last four commands in its folder. `npm test` does not open a window. `npm run build` checks TypeScript and generates `dist/` and `dist-electron/`. `npm run dev` opens the desktop window.

4. The Linux package has the script `npm run dist:linux`. After the tests and the build it produces an AppImage and a DEB in `release/`, named `PlanciaComandi-linux-<version>-<arch>.AppImage` and `.deb`. It has not been tested in person on Linux.

## 3. First start

1. The window starts in the workspace with no open terminals. Click **New session** (initially **Nuova sessione** in Italian).
2. Enter an optional **Name**; leave it empty for a numbered name.
3. For a **Standard** session, choose a **Shell** and **Folder**. **Browse** opens the folder picker. The first proposed folder is your home directory; later the app offers the last used folder.
4. Click **Open** and wait for the prompt. If the folder is invalid or the terminal module cannot load, correct the displayed error.
5. Type a shell command as you would in your system terminal.

Shells depend on the computer: **Windows PowerShell**, **PowerShell 7**, **Command Prompt** and **Git Bash** on Windows; **Login shell**, **zsh**, **bash** and **fish** on macOS/Linux, when present in detected locations. The landing shows the same list by platform.

From 0.3.13, on first launch without a valid saved language, the app uses the first preferred system language: Italian for `it`, `it-IT` or `it-CH`, English for other languages (such as `en-GB` or `pt-BR`). If the list is unavailable it uses the application locale and finally English. Open **Settings** to choose **Italiano** or **English**: an existing saved preference takes precedence after an update or a system-language change too. The initial theme follows the system; you can force **Light** or **Dark**. The loading screen before preferences are read remains Italian.

From release 0.3.12, on macOS move the window by the session title or free space in the top bar, as well as the logo area. View and sidebar-menu buttons remain clickable; terminals, selections and dialogs do not drag the window. Leave native full screen before moving it. Windows retains its system title bar.

### 3.1 Project profiles on macOS

On Apple Silicon macOS, choose a **Profile** in **New session**. The profile applies to the shell, CLI tools, and the processes they start. On Windows, when the production helper and its SHA-256 manifest are present, **New session** can offer **Project-only writes**. The session writes directly in the chosen folder. That session’s SID receives an ACE only there, and the ACE is removed at close by the same verified helper. If the close does not finish, the next startup removes only folders still listed in the grants registry, and only when the real path still matches the record. If removing the permission fails, that record stays and the next startup tries again. The permission lasts only for that session. Files moved into the folder from the same disk do not receive the ACE. A file moved out during the session keeps the inherited ACE: the session can still write it until the session closes, and that SID is not reused afterwards. The scan uses `lstat` and does not follow links, once before the grant and again after. It does not see what appears in the gap between the two: if the second scan finds a hard link, a junction or another reparse point, the permission is removed at once and the session does not open. `git clone --local` and pnpm use hard links and are rejected in this profile. The project gains `.plancia-tmp` for TEMP and TMP: it is not deleted and it is not in the project’s gitignore. Git is the safety net for the changes. Two write sessions cannot be opened on nested folders or on the same folder, including while the first is still opening. The verified helper scans attributes with the user’s token, and the hash is checked again before every run, including the grant, the removal and each startup cleanup. A junction is not followed: the ACL of an outside folder stays as it is. If a policy blocks it, the message stays the blocked-helper one.  The installed app starts the helper from the app resources after the SHA-256 check, which is repeated immediately before launch. Only the portable build copies it to `%LOCALAPPDATA%\Plancia Comandi\helpers`, with a protected DACL. This profile leaves the network open. **Isolated environment** is not available. A blocked helper does not open a Standard session: that session opens only if you choose it. Writes to a network share or a mapped drive have not been tested on Windows. The app reads the Windows build and UBR with `reg.exe` before offering the profile: if that read does not finish in time, if `reg.exe` fails, or if it does not return the build, **Project-only writes** does not appear. The session uses the helper with the restricted token, the session SID, an ACE on the chosen folder and a Job. **Isolated environment** is not available on Windows.

| Profile | How it works |
| --- | --- |
| **Standard** | Opens a shell with your regular user permissions in the selected folder. |
| **Project-only writes** | Uses Seatbelt, the macOS sandbox, and works with Docker stopped. You can use the shell and tools installed on your Mac. Reads follow your user permissions, and writes are limited to the workspace volume. Programs that use macOS services or local sockets may behave differently. |
| **Isolated environment** | Uses Docker Desktop. The Linux container starts in `/project` with only the workspace volume shared from the Mac, a temporary home, and networking disabled. The available tools depend on the image. You can paste text. Clipboard images and dragging files from the Mac are disabled. |

A **dedicated APFS volume** is a filesystem with its own root. It can live on the same physical disk as your Mac’s other volumes. A folder such as `~/Progetti/mio-progetto` usually sits on the same volume as your home folder. For an ordinary folder, select **Create or reopen an independent APFS copy when needed** before opening a protected profile. Plancia creates a separate volume for the copy the first time. To write directly to the project, select the root of its dedicated APFS volume under `/Volumes`.

Copies persist in `protected-workspaces`, inside Plancia’s application data directory. To reopen one, select the original folder and tick the same option. Close the current session before reopening the same copy with the other profile. Edits and commits stay in the copy, which has its own Git repository. The initial copy includes commits, tags, branches, and working-tree files. Recreate the staging state as needed.

In `projectIsolation`, you can configure the copy’s maximum capacity (`imageSizeMiB`, 8192 MiB), command timeouts (`commandTimeoutMs`, 15000 ms, and `gitTimeoutMs`, 120000 ms), and the Docker image (`dockerImage`).

### 3.2 Manual check on Windows 11 as a standard user

The `windows-2025` CI runner is an administrator. A green run does not prove the behavior of a standard account. On Windows 11, with an account that is not an administrator:

1. Install the per-user NSIS package. The installer must not ask for UAC elevation: `perMachine` is false and the package does not request an administrator execution level.
2. Open **New session**, choose **Project-only writes**, a local folder you own, and **Command Prompt**.
3. Run `exit 7`. The shell’s exit code is 7.
4. A write in a user-profile folder outside the chosen one, and a write to `HKCU\Software\…`, must be denied.
5. During `ping`, Ctrl+C stops `ping` and leaves the shell usable (`echo ok`).
6. Close the session and, in Task Manager, confirm that neither `ping.exe` nor `plancia-win-launch.exe` remains.
7. If the helper is blocked, the dialog shows the blocked message and does not open a **Standard** session.

Follow the [example with a project cloned from GitHub](#81-edit-a-github-project-in-a-sandbox) to open both profiles and bring a commit back to the original clone.

## 4. Sessions and views

With defaults you can keep up to **12 sessions**, including exited sessions not removed. `sessions.maxSessions` allows 1–32 sessions after restart; the limit message displays the configured number. Close one before creating another when the limit is reached.

- **Select:** click a sidebar row, terminal title or terminal content. A thicker colored border identifies the active session, which receives keyboard input. In multiple views, activating an already visible pane preserves its position and the positions of the others.
- **Rename:** click the **Rename** pencil or double-click the name. Press Enter or move focus away to save; Esc cancels. Names are limited to 80 characters.
- **One:** a square icon. Shows only the selected session.
- **Side by side:** an icon of two rectangles next to each other. On opening, shows the selected session and the next one. The button is disabled when only one session is open; the tooltip says to open at least two.
- **Stacked:** an icon of two rectangles, one above the other. Shows the same two sessions, one above the other. This button is also disabled with only one session.
- **Grid:** an icon of four squares. Available from three sessions upward. With three sessions the fourth pane stays empty. Below three sessions the button is disabled and the tooltip asks you to open at least three.
- **Which sessions you see:** opening a multiple view starts the group at the selected session and follows sidebar order, wrapping after the last session. A session is not shown twice. Clicking an already visible pane, or its sidebar row, changes only the active session. Switching between Side by side and Stacked preserves the pair and its order. Selecting a hidden session in the sidebar shows a new group starting at that session; the **Tile** command also explicitly chooses a new pair.
- **Remembered view:** the choice stays saved. If too few sessions are open, you see **One** and the chosen view's button is disabled; when there are enough sessions, that view comes back on its own. If you close sessions until the view is no longer possible, the choice becomes **One** and is saved that way.
- **Tile:** the columns icon in a row, or Command-click on macOS and Ctrl-click on the other systems, selects that session and switches to **Side by side** when at least one other session exists. With only one session the button is disabled.
- **Close:** click **×** in its row. **Working** or **Action** states trigger a confirmation; other states close immediately. The terminal process is stopped.

From version 0.3.10, switching sessions or views preserves the terminal and its displayed output. Hidden sessions continue parsing output; returning to a session must not insert historical control replies into the shell prompt or CLI input. Closing the session releases its terminal. Native Windows/macOS smoke uses synthetic PTY programs; it does not certify every possible Codex CLI scenario. Personal feedback does not separately detail both scenarios, versions or platforms. See C28 checks and limits in [PLAN.md](PLAN.md).

From release 0.3.11, C29 also includes the M30 requirement. With history available, use the wheel/trackpad or drag the vertical thumb: scrolling works in **One** without switching layouts. Text and cursor remain inside the display area after view, font or window-size changes. An inactive bar is normal when no history exists. Full-screen CLIs may use an alternate buffer without scrollback; scrolling then depends on the CLI’s own commands. Synthetic checks and limits of real-system testing are recorded in [PLAN.md](PLAN.md). Release 0.3.11 is published with verified Windows x64/macOS ARM64 packages and checksums.

xterm 5 limitation: after large resizes, an alternate buffer activated later can retain the previous view’s row capacity. The local probe retained 22 extra rows; more output did not grow that buffer. The app does not add history to the full-screen program.

An exited process remains visible as **Exited** with its exit code. Read its output before closing the session. Open a new session to restart work.

A full quit terminates sessions and does not restore them. Names, selection and output are not saved for the next start. The chosen view is. On macOS closing the last window normally leaves the app and its sessions running; quitting the app terminates them. There is no general quit confirmation that checks all sessions.

## 5. Status and alerts

| State | Estimated meaning |
| --- | --- |
| Starting | No output has arrived yet, within the initial grace period. |
| Working | The program produces output or there are signs of activity. |
| Idle | No recent signs of work, or a recognized prompt. |
| Action | The title or last screen lines suggest a request for input. |
| Exited | The process has exited. |

The app evaluates, in order: process exit, startup, an input request, an animated/working title, markers on the last lines, a recognized prompt, output bursts, a child process on the normal screen, and finally inactivity. A frozen working title is ignored after 3 seconds; a visible marker can hold **Working** for up to 12 seconds after output. A recognized prompt uses 280 ms; an output burst uses 900 ms. A silent child holds working for 8 seconds on the normal buffer, not in a full-screen TUI. Timings are configurable.

Action requests remain visible for at least 1.8 seconds to reduce flicker. Child-process information is polled roughly every 2.5 seconds using OS tools; it is not instantaneous.

In **Settings → Alerts**, enable **System notification** and **Dot in the sidebar** separately. The app reports a session becoming idle after sufficiently long work or requesting action, when it is not the active session with the window focused. Work shorter than 1.6 seconds does not generate an idle-again alert; an action request can still trigger one. The initial prompt does not notify.

The active session toolbar shows when the status was last evaluated. An **Idle** session can keep receiving evaluations even without output. After 8 seconds without a valid evaluation at the default settings, the badge shows **Not updated**. Open **Status details** using the arrow beside the shell type on the session card. The rows show the reason, last valid evaluation and last terminal output. For expired status the reason includes the last estimated phase. Use Tab to reach the arrow, then press Enter or Space. Details start collapsed, and periodic updates preserve the choice for each session.

On recovery, Plancia shows the current evaluation and skips completion alerts for the interruption. An exited session remains **Exited**. If the time is frozen in the remote image, compare it with the local window. The capture may be showing an older frame.

A tiled but inactive session may still generate alerts. Its dot clears when you watch it with the window focused; clicking a notification returns to that session. System alerts depend on OS permissions and, on Linux, the available notification service.


## 6. Configuration

### 6.1 Interface preferences

Open **Settings** to apply and save changes immediately. **Terminal size** ranges from 11 to 22, initially 14. **Show why the status was chosen** adds the reason to the badge tooltip. Open the arrow on the card to read the reason and times directly. **Reset timings** resets the detection parameters, including patterns.

In **Settings → Power**, turn on **Caffeine mode**. The preference is off by default and your choice is saved. Plancia asks the system to prevent automatic sleep while at least one session is running, including when the terminal is idle or the window is hidden. Turn the option off to release the blocker immediately. The blocker also releases when you close the last running session, when its shell exits or when you quit the app. The display can turn off. Manual sleep and system power policies take precedence.

The central user preferences file is `settings.json` in the directory Electron returns as `userData`. Use **Open the configuration file** to find the actual path. Usual locations are:

| OS | Usual path |
| --- | --- |
| macOS | `~/Library/Application Support/Plancia Comandi/settings.json` |
| Windows | `%APPDATA%/Plancia Comandi/settings.json` |
| Linux | `$XDG_CONFIG_HOME/Plancia Comandi/settings.json`, otherwise `~/.config/Plancia Comandi/settings.json` |

Saved fields are `theme`, `locale`, `layout`, `fontSize`, `caffeine`, `notifyDesktop`, `notifyBadge`, `showReasons`, `lastShellId`, `lastCwd` and `status`. Initial theme `system`, language derived from the system (`it` or `en`), layout `single`, both alerts enabled, reasons hidden. `layout` accepts `single`, `split`, `stack` or `grid`; an unknown value falls back to `single`. The last shell and folder are reused for new sessions; an unavailable shell identifier falls back to the first detected choice. Unix shells start as login shells (`-l`); the initial Windows choice is Windows PowerShell with `-NoLogo`.

**Preference recovery from version 0.3.6**

Saving first writes a temporary file in the same directory and then replaces `settings.json`. A failure before replacement preserves the last configuration; language, theme and other changes remain active only for the current session and a warning appears. A later successful save clears the warning. Replacement does not guarantee durability after power loss or filesystem failure.

1. Close the app before editing or recovering a file manually. The locations above identify the folder; if `settings.json` exists, **Open configuration file** reveals it in the file manager. Then exit the app.
2. If JSON/UTF-8 is invalid, the root is not an object or the file exceeds `settings.maxBytes`, the current file is moved to `settings.json.bak` before defaults are used. If that name already exists, another unique name ending in `.bak` is created; older backups are not overwritten. Inspect the copy, repair it if needed and restore it as `settings.json` only with the app closed. Copies may contain private paths and patterns: do not share them automatically.
3. If the app cannot read or preserve the file, it does not overwrite it. The **Preferences unavailable** warning means changes remain in memory until exit. Check permissions, free space and that `settings.json` is a regular file, then restart. Leaf symlinks are refused.
4. If **Could not save preferences** appears, fix the access or space problem and change a preference again to retry; the last saved configuration remains available. An abrupt exit may leave a `settings.json.tmp-*` file: it is not loaded as configuration. Retain it for inspection and manage it only with the app closed.

Migration from `Molo`/`molo` preserves the original and atomically saves only recognized fields. A corrupt legacy file within the limit is copied to `.bak` in the new folder; an oversized or unreadable legacy file stays at its original location, with writes blocked for the session. New files use Unix mode `0600` and new directories `0700`; Windows relies on profile ACLs rather than POSIX bits.

The same folder contains `diagnostics.jsonl` and, after rotation, `diagnostics.jsonl.1`: app-generated logs are bounded by `diagnostics.maxBytes` per file. They contain a timestamp, static event, allowlisted system code and, when available, an allowlisted operation. Raw messages, stacks, environment, paths, clipboard and terminal output are not saved; unknown codes become `UNKNOWN`. If the local log is unwritable, the console receives the same metadata only. No remote upload. This filter covers messages managed by the app: shell output, dependencies and Electron/system diagnostics remain outside its control.

Quit the app before editing JSON manually, keep a copy if it contains customizations, and restart after saving. The file is not reloaded automatically. A missing or unreadable/invalid file uses defaults; a nonexistent last folder falls back to home. If the current file does not exist, the app searches for and copies the file from the former `Molo`/`molo` directories, retaining the original.

### 6.2 Advanced timings and patterns

Numbers are milliseconds except for the two quantity thresholds. Names below are JSON keys inside `status`.

| Key | Default | Range | Purpose |
| --- | --- | --- | --- |
| `quietTimeoutMs` | 900 | 200–30000 | Silence after an output burst. |
| `promptIdleTimeoutMs` | 280 | 50–10000 | Wait for a recognized prompt. |
| `busyMarkerQuietMs` | 12000 | 500–120000 | Working marker still visible. |
| `childQuietTimeoutMs` | 8000 | 500–120000 | Silent child on the normal buffer. |
| `startupGraceMs` | 800 | 0–10000 | Period before the first output. |
| `titleBusyMaxMs` | 3000 | 500–60000 | Maximum trust duration for a frozen title. |
| `burstBytes` | 16 | 1–500 | Chunk-length threshold, measured by the code as string length. |
| `burstCount` | 3 | 1–20 | Number of chunks in the window. |
| `burstWindowMs` | 500 | 50–5000 | Window for counting chunks. |
| `minBusyForNotifyMs` | 1600 | 0–60000 | Minimum work duration for an idle-again alert. |
| `attentionHoldMs` | 1800 | 0–10000 | Hold duration for Action. |

Example partial file without credentials:

```json
{
  "theme": "system",
  "locale": "it",
  "status": {
    "quietTimeoutMs": 900,
    "extraIdlePatterns": ["^ready>"],
    "extraBusyPatterns": ["compiling"],
    "extraAttentionPatterns": ["allow this edit"]
  }
}
```

Missing fields receive defaults; numbers are rounded and clamped to the allowed range. The three lists add JavaScript regexes to built-in rules without replacing them: up to 40 strings per list, each 1–299 characters; out-of-range entries are excluded as in earlier versions. Matching uses at most the last 4096 visible string units: idle uses the last nonempty line, busy the last 10 rows and attention the last 12. Syntactically invalid regexes are ignored with a warning; valid ones keep working. Custom results arrive asynchronously; built-in rules apply while waiting, so an estimate can update shortly after the output.

If matching takes too long or is unavailable, a warning appears above the terminals: all three custom lists are suspended for all sessions while standard detection remains active. PTYs and the bridge keep working. Suspension lasts until the lists change or the app restarts; changing only language, theme or timings does not clear it. To recover, fix the patterns with the app closed and restart, or use **Settings → Reset timings**, which resets every detection parameter and also empties all three lists. Restarting with the same expensive pattern can suspend it again. Patterns are heuristic signals, not command-execution controls.

### 6.3 Application configuration file

M37/0.3.16 adds `sessions` and `processSnapshot`. All six fields accept finite numbers only: missing fields, strings, booleans or nonfinite values use defaults; numbers are rounded and clamped. `retainedBacklogChars` never exceeds `maxBacklogChars`, including when missing. Defaults preserve 0.3.15 behavior. The backlog limit concerns per-session history, not live chunks or the app’s total memory. Other parameters still in modules remain outside this milestone.

In M32/0.3.14 source, child-process detection uses one shared query for live sessions, including hidden ones. No query is launched without live sessions, or when all sessions have exited or are closing; an in-flight query is cancelled. Opening another session does not bring the deadline forward. With defaults, the next check starts at least 2500 ms after the previous response. Errors cause waits of 10, 20, 40 and then 60 seconds, without overlapping requests.

After the third consecutive error, **Process detection unavailable. Other status signals remain active.** appears. Terminals, input and output/title detection keep working; process evidence becomes unknown. Retries continue automatically, and the first valid response clears the warning and restores the normal interval. The feature does not bypass Windows permissions or policies; the specific Windows 11 Constrained Language Mode and AppLocker checks have not been run on this Mac.

`config/app.config.json`, in the application folder, holds clipboard, drag-and-drop, input and custom-pattern limits. It contains no secrets. At startup the app reads the file and ignores unknown keys; missing or nonnumeric fields use defaults, while numeric values are rounded and clamped to the allowed ranges. Changes require a restart. In an installed app the same file lives in `resources/config`, outside the inner archive, so it can be edited without rebuilding.

| Key | Default | Range | Use |
| --- | --- | --- | --- |
| `sessions.maxSessions` | 12 | 1–32 | Maximum sessions, including exited sessions not removed; also the pending matching-request capacity. |
| `sessions.maxBacklogChars` | 300000 | 1000–2000000 | Per-session backlog threshold, in JavaScript string units. |
| `sessions.retainedBacklogChars` | 250000 | 1000–maxBacklogChars | Text retained after exceeding the threshold; never above the threshold, including when missing. |
| `sessions.statusIntervalMs` | 400 | 100–5000 | Phase evaluation interval, in ms. |
| `sessions.statusHeartbeatMs` | 2000 | 1000–20000, at least the evaluation interval | Periodic publication of unchanged evaluations, in ms. |
| `sessions.statusStaleAfterMs` | 8000 | 3000–120000, at least three publication intervals | Age at which an evaluation is **Not updated**, in ms. |
| `processSnapshot.unixTimeoutMs` | 4000 | 500–60000 | `ps` timeout, in ms. |
| `processSnapshot.windowsTimeoutMs` | 8000 | 500–60000 | PowerShell snapshot-command timeout, in ms. |
| `clipboardImages.directoryName` | `clipboard-images` | one path segment: lowercase letters, digits and hyphens | Folder created inside the user-data directory, not an absolute path. |
| `clipboardImages.filePrefix` | `img` | an initial lowercase letter, then letters, digits or hyphens | Prefix of `prefix-time-code.png` files. |
| `clipboardImages.maxBytes` | 12582912 | 65536–33554432 | Maximum size of the clipboard image read and of the saved PNG. |
| `clipboardImages.maxEdgePx` | 8000 | 256–16000 | Maximum accepted image edge, in pixels. |
| `clipboardImages.maxKeep` | 40 | 1–200 | How many recent images to keep. |
| `clipboardImages.maxAgeHours` | 24 | 1–720 | Generated images older than this are deleted. |
| `terminal.maxWriteChars` | 200000 | 1000–1000000 | Maximum length of one write to the terminal. A paste is 12 characters shorter, so the bracketed-paste markers still fit. |
| `drop.maxFiles` | 20 | 1–50 | How many dropped files to insert. |
| `drop.maxPathChars` | 4096 | 32–32767 | Maximum length of one dropped path. |
| `settings.maxBytes` | 262144 | 16384–1048576 | Maximum bytes before JSON/UTF-8 reading; finite numbers are rounded and clamped. |
| `diagnostics.maxBytes` | 65536 | 4096–1048576 | Byte limit for each of the two rotating local logs. |
| `statusPatterns.budgetMs` | 50 | 10–250 | Millisecond budget for compilation and matching of one request; expiry suspends custom patterns. |
| `statusPatterns.startupTimeoutMs` | 2000 | 500–10000 | Maximum wait for the matching service to start, separate from the request budget. |
| `statusPatterns.maxInputChars` | 4096 | 256–32768 | Maximum visible text copied before selecting the rows to examine. |
| `statusPatterns.workerMemoryMb` | 32 | 16–128 | JavaScript engine old-generation memory limit in MB; not an app-wide memory limit. |
| `childPolling.intervalMs` | 2500 | 1000–60000 | Minimum wait after a successful snapshot, in ms. |
| `childPolling.initialBackoffMs` | 10000 | 10000–60000 | Wait after the first error, in ms. |
| `childPolling.maxBackoffMs` | 60000 | initialBackoffMs–60000 | Cap for doubling after errors; never below the initial value. |
| `childPolling.unavailableAfter` | 3 | 1–10 | Consecutive errors before the warning. |

The four `childPolling` fields accept only finite numbers: missing or other types use defaults; numbers are rounded and clamped. The actual wait after an error is never below `intervalMs`. **Reset timings** changes status preferences only, not these central-file parameters.

Example without secrets:

```json
{
  "clipboardImages": {
    "directoryName": "clipboard-images",
    "filePrefix": "img",
    "maxBytes": 12582912,
    "maxEdgePx": 8000,
    "maxKeep": 40,
    "maxAgeHours": 24
  },
  "terminal": {
    "maxWriteChars": 200000
  },
  "drop": {
    "maxFiles": 20,
    "maxPathChars": 4096
  },
  "statusPatterns": {
    "budgetMs": 50,
    "startupTimeoutMs": 2000,
    "maxInputChars": 4096,
    "workerMemoryMb": 32
  },
  "childPolling": {
    "intervalMs": 2500,
    "initialBackoffMs": 10000,
    "maxBackoffMs": 60000,
    "unavailableAfter": 3
  },
  "sessions": {
    "maxSessions": 12,
    "maxBacklogChars": 300000,
    "retainedBacklogChars": 250000,
    "statusIntervalMs": 400,
    "statusHeartbeatMs": 2000,
    "statusStaleAfterMs": 8000
  },
  "processSnapshot": {
    "unixTimeoutMs": 4000,
    "windowsTimeoutMs": 8000
  }
}
```

## 7. Keyboard, clipboard and links

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| New session | Command+T | Ctrl+Shift+T |
| Close active | Command+W | Ctrl+Shift+W |
| One / Side by side / Stacked / Grid | Command+\ | Ctrl+Shift+D |
| Settings | Command+, | Ctrl+Shift+, |
| Tile a row | Command-click | Ctrl-click |
| Copy selection | Command+C | Ctrl+Shift+C, or Ctrl+C when text is selected |
| Paste | Command+V | Ctrl+Shift+V |
| Interrupt the command | Control+C | Ctrl+C with no selection |

On macOS the menu bar has **Edit**, with **Undo**, **Redo**, **Cut**, **Copy**, **Paste** and **Select All**. The labels follow the app language. The **View** menu retains zoom and full screen; **Reload**, **Force Reload** and **Toggle Developer Tools** are removed, along with their menu shortcuts, both in packages and during `npm run dev`. **View**, **Window** and commands in the macOS **Plancia Comandi** menu follow the language selected in the app Settings, independently of the system language. Switching IT/EN updates menus immediately, without restarting or reloading the interface. About, Hide, Quit, zoom and window actions are also translated. Dynamic **Services** contents and system dialogs remain managed by macOS. Restart `npm run dev` to apply source updates. On Windows and Linux the bar opens with Alt; **Copy** and **Paste** use Ctrl+Shift+C and Ctrl+Shift+V, so Ctrl+C stays available for the command.

Right-clicking the terminal opens **Copy** and **Paste**. **Copy** is disabled when nothing is selected. Copy and paste use the system clipboard. Paste uses xterm.js and preserves its bracketed-paste delimiters when enabled by the program. From M36/0.3.15, text containing LF or CR, including a single line with a trailing newline, requires confirmation when effective bracketed paste is off. This applies to the keyboard shortcut, **Edit → Paste**, the context menu, native paste and dragged text. One line without a newline and enabled bracketed paste remain immediate. Always check commands and their origin: bracketed paste depends on the receiving program and does not make arbitrary text safe. A paste burst far beyond ordinary use can insert the same text twice when the second signal arrives after the app has already forgotten the first.

**Paste multiple lines?** names the destination session and warns that the shell may run commands immediately; it does not show clipboard contents. **Cancel** is initially focused: Enter on that button, Esc or a click outside cancel without sending text. Tab/Shift+Tab move between **Cancel** and **Paste**; choose **Paste** to send once. The dialog keeps keyboard focus; when it closes, focus returns to the terminal. The app keeps the original destination and text already captured within the configured paste limit; it does not read the clipboard again after confirmation. Further pastes and session shortcuts are ignored during the decision. Closing or ending the destination session cancels the pending request. The confirmation adds no log, saved copy or remote transfer of the text.

On Windows and Linux, Ctrl+C copies the selection and clears it, so the next Ctrl+C interrupts the program. With no selection, Ctrl+C sends the interrupt immediately. On macOS the interrupt is Control+C; Command+C copies and does not interrupt. The copy shortcut with no selection is not sent to the program.

Dragging one or more files into the terminal inserts their paths, quoted for that session's shell and separated by a space, with one trailing space. A path that contains a line break is not inserted. Dragged text, with no files, is pasted as text. The app does not open a dropped file in place of the terminal and does not open new windows from a link.

For **Windows PowerShell** and **PowerShell 7** sessions, dropped paths and pasted-image paths preserve straight and typographic apostrophes. Each apostrophe appears doubled in the inserted line: that is shell syntax, while the original name stays unchanged. This applies to app-generated paths; clipboard text is still pasted as text.

To use fish, choose **fish** in the **Shell** field of **New session**. Dropped paths and pasted-image paths preserve spaces, apostrophes and backslashes, including trailing ones. The inserted line may contain added backslashes: they are fish syntax and the original name stays unchanged. The generic **Login shell** choice keeps POSIX quoting even when it launches fish; explicitly select **fish** for these paths. If you change shells with a command inside a session, quoting continues to follow the initial choice. Free clipboard and dropped text are not quoted.

If the clipboard holds an image and you paste, the app saves it as a PNG in its own folder inside the user-data directory and pastes the quoted path, with a trailing space. The file name is generated by the app. Images older than the configured time, and images beyond the maximum count, are deleted. If the image is not acceptable, paste uses the clipboard text.

Esc closes dialogs; otherwise it passes through to the terminal. Session shortcuts do not apply while a dialog is open. Clicked HTTP and HTTPS links in the terminal open in the external browser; other protocols are ignored.

### 7.1 Presentation page

The static page in `docs/`, prepared for GitHub Pages, presents the app and links packages and manuals; it does not run terminals in the browser. On first opening it uses Italian for an Italian preferred browser language and English otherwise. **IT** and **EN** change the language and remember it in the browser; a link with `?lang=it` or `?lang=en` overrides the saved choice for that visit. Site language is independent of the desktop app language.

The initial theme follows the system. The moon/sun control switches to the opposite theme and remembers the choice. If browser storage is unavailable, controls work for the current visit. In the gallery, **Dark theme**, **Light theme** and **Settings** change the image; arrow keys, Home and End work when a gallery control has focus. **Download** leads to Windows x64 and Apple Silicon arm64 macOS packages; compare the SHA-256 files and read the unsigned-package notices. The home icon links to `https://glaucosilvestri.it`. The project credit is centered in the footer between the app name and the GitHub, Manual and License links. Without JavaScript the page remains readable in Italian with static links, but selectors do not work. The public address is `https://planciacomandi.glaucosilvestri.it/`, confirmed for M40 with verified DNS and HTTPS. The initial C4 publication used the GitHub Pages address; the site is still published from `main:/docs`. See chapter 12 for local preview.

## 8. Practical examples

**Two tasks:** open a session named “Project” in your code folder and a “Checks” session in the same folder. Select the first and click the **Side by side** icon. Use the first for an already installed CLI and the second for the project's validation commands. Click the intended tile before typing. To give an image to a CLI that accepts a path, copy and paste it into the terminal, or drag it in: the file path appears.

**Understand a status.** Open **Status details** on the session card and compare the last evaluation with the last output. If a program still appears to be working, check whether it keeps redrawing the screen or leaves a working marker before adjusting timings. Treat the status as an estimate.

**Try indicators without AI**, from a checkout with Bash on macOS/Linux:

```bash
PLANCIA_DEMO=1 npm run dev
```

The demo opens an ordinary shell and one running `scripts/demo-codex.sh busy`, selects and saves the dark theme and tiles the sessions. The script simulates activity without AI calls. In a Bash shell, also try `bash scripts/demo-codex.sh attention` or `bash scripts/demo-codex.sh idle`; Ctrl+C stops the simulation. The legacy `MOLO_DEMO=1` alias remains supported. The demo does not use an isolated settings profile.

### 8.1 Edit a GitHub project in a sandbox

From the Mac terminal or a **Standard** session, clone the project into an ordinary folder. Replace `OWNER/REPOSITORY` with your GitHub repository path.

```bash
mkdir -p "$HOME/Progetti"
git clone https://github.com/OWNER/REPOSITORY.git "$HOME/Progetti/mio-progetto"
```

#### Without Docker

1. Open **New session**. Under **Profile**, choose **Project-only writes**.
2. Use **Browse** to select `~/Progetti/mio-progetto` as the **Folder**. Tick **Create or reopen an independent APFS copy when needed**.
3. Choose a **Shell** and click **Open**. The shell starts in the copy, and `pwd` shows the volume path on the Mac. You can use the tools installed on the Mac here.

#### With Docker

1. Install Docker Desktop for Apple Silicon at `/Applications/Docker.app` and start it. [Official installation guide](https://docs.docker.com/desktop/setup/install/mac-install/)
2. In Docker Desktop, open **Settings → General**, select **Apple Virtualization framework** and **gRPC FUSE**, then click **Apply & restart**. [Docker Desktop settings](https://docs.docker.com/desktop/settings-and-maintenance/settings/#general)
3. From the Mac terminal, download the default image before opening the protected session.

   ```bash
   docker pull --platform linux/arm64 alpine/git:2.52.0
   ```

   If you configured a different image in `projectIsolation.dockerImage`, load that image. Use a Linux ARM64 image with Git, `/bin/sh`, `awk`, and `/bin/sleep`. The only volume the image may declare is `/git`, which Plancia mounts as temporary storage.

4. In Plancia, open **New session** and choose **Isolated environment**. Select `~/Progetti/mio-progetto`, tick the copy option, and click **Open**. Inside the container, `pwd` returns `/project`. To reopen the same copy, create another session from the original folder and tick the same option.

#### Bring a commit back to the original clone

In the protected session, create a branch, edit a project file, and commit. This example uses `README.md`. Replace the example name and address with the Git identity you want to use. The local author configuration stays in the copy’s repository after the container closes.

```bash
git switch -c modifica-progetto
# Edit README.md, then run the following commands.
git add README.md
git config --local user.name "Given Name Surname"
git config --local user.email "email@example.com"
git commit -m "Update the README"
```

Keep the protected session open. Hover over its path in the sidebar to see the copy’s path on the Mac. From a **Standard** session, run `git status` to check that the original clone is ready to switch branches. Replace the example path with the one Plancia shows and import the commit into a new review branch.

```bash
COPIA="/percorso/sul/Mac/mostrato-da-Plancia"
cd "$HOME/Progetti/mio-progetto"
git fetch "$COPIA" refs/heads/modifica-progetto
git switch -c revisione-modifica-progetto FETCH_HEAD
```

Review the changes in the original clone. Run any GitHub operations from there using the Mac’s normal configuration and credentials. Git transfers commits. To include uncommitted files, commit them in the copy first.

To work directly on the clone’s files, clone into the root of a dedicated APFS volume, for example `/Volumes/MioProgetto`. In **New session**, select that root with the protected profile you want.

## 9. Troubleshooting

From 0.3.9 source, a handled startup or window-loading failure shows a native dialog in the language of already-loaded preferences; before loading them it uses Italian. The dialog contains `STARTUP_FAILED`, without paths or raw technical messages. Close it and retry; if it returns, report the code. The app exits with code 1 and writes only allowlisted diagnostic metadata to stderr. Development tracing need not be enabled.

| Problem | What to do |
| --- | --- |
| Browser asks you to open the desktop window | Use Electron started with `npm run dev`, rather than the Vite page. |
| Terminal unavailable / `node-pty` error | On Windows check that `node_modules/node-pty/prebuilds/win32-x64` or `win32-arm64` contains `pty.node`, `conpty.node` and `conpty_console_list.node`, then run `npm ci` again. On macOS first repeat `npm ci` to check the prebuild in Electron; if compilation is needed, prepare native tools and run `npm run rebuild`. On Linux use `npm run rebuild`. Repeat the check after changing Electron, then restart. |
| Invalid folder | Use **Browse** to select an existing, accessible directory. An `app.asar` archive is not a valid working folder. |
| The folder requires an independent copy | Tick **Create or reopen an independent APFS copy when needed** and click **Open**. |
| **Isolated environment** requires Docker, the image, or gRPC FUSE | Check that Docker Desktop is running with the local Linux ARM64 engine and follow the [Docker setup](#with-docker). |
| The project volume is busy | Close sessions and applications that use it, then try opening the project again. |
| Shell is missing | Install it in a detected location or in `PATH` where supported, and restart. There is no arbitrary shell-command field. |
| CLI command not found | Confirm it works in the chosen shell and that its login profile configures `PATH`. The app does not install CLIs. |
| Unexpected status | Read the actual output, enable reasons and check timings and patterns. Continuous redraws and unusual prompts can produce wrong estimates. |
| Custom-pattern warning | Standard detection continues. Fix the lists and restart, or use **Reset timings** in settings; see 6.2. |
| No notification | Check both switches and OS permissions; the active session in a focused window does not notify. On Linux check the notification service. |
| Development port is occupied | After verifying its identity, stop the other development process using `47231`, then retry. The port is fixed and does not change automatically. |
| Edited JSON is not used | Quit the app, check syntax and path, save and restart. Invalid files use defaults; a later UI change may rewrite the file. |
| Sessions missing after restarting | Session restoration is not implemented; open new sessions. |

When reporting issues, share version, OS, reproduction steps and messages with personal data removed. Do not automatically attach screenshots, complete logs, histories or settings containing private paths.

## 10. Updating and removal

To update a checkout, finish tasks, quit the app and inspect local changes with `git status` first. Update only to the revision approved by the maintainer, preserving your files; then run `npm ci`, `npm test` and `npm run build`. Restart with `npm run dev`. Do not use destructive resets to resolve divergence.

For a package, follow the replacement/installation procedure for the verified release on the same platform and architecture. The app does not manage automatic updates. Remove a compiled app using OS tools; the Windows installer is configured to retain user data. Data remains in the directory revealed by settings: if you want to remove it, first copy useful preferences and verify the path. Do not delete working folders or credentials belonging to launched programs.

To stop using source, stop the app; retain the checkout if it contains changes or data you need. Removing the app does not remove separately installed Git, Node.js, shells or CLIs.

## 11. Security and limitations

From version 0.3.7 source, unnecessary web permissions (for example location and camera) are denied automatically. They are not needed for terminals, copy/paste or native notifications. Foreign windows or documents cannot use the app’s privileged bridge; shells retain the user’s permissions.

Packages from version 0.3.8 onward turn off command-line Node execution and check the integrity of the internal archive. `pty.node` and the `config` file stay outside that check. Without a signature, whoever can modify the binary can modify the check too. The published 0.3.7 packages do not have it. Linux is not verified. The published binary still accepts `--remote-debugging-port` and `-pipe`: from there the renderer can be reached and the terminal can be written. That is a residual risk (I-04), not a smoke-only feature. When smoke uses that port, it binds it to `127.0.0.1`.

Plancia Comandi is a local terminal running with your permissions, without workspace confinement. Do not run it with elevated privileges or treat the renderer sandbox as protection against typed commands. Shells inherit almost the entire process environment, potentially including sensitive variables.

The app does not manage API keys or a keychain and does not independently send prompts to AI providers. A launched CLI may do so under its own configuration and consent controls. Check authentication, permissions, accessible files and destinations before giving it private content. `settings.json` must not contain secrets.

Output and session names remain in memory, but shells may save history and programs may write logs, files or use the network. Notifications contain the session name; clipboard, screenshots and diagnostics can reveal data. A pasted image stays in an app folder until cleanup removes it, and any program running with your permissions can read it. The app does not guarantee automatic redaction. Scrollback and backlog are bounded: older output can be lost. Do not use them as a permanent archive.

Status detection is not a tool-control protocol. A TUI redrawing while waiting can stay **Working**; a command ending with a prompt-like line can appear **Idle** prematurely. The UI confirms only closures it considers working or awaiting action; a full quit has no such protection.

The window loads only the app's own pages. Production scripts come from the app's files, not from the Internet. xterm.js applies the terminal colors in the page, because they depend on the selected theme. With `npm run dev` the development server stays on this computer, at 127.0.0.1 port 47231; the page opened by itself in a browser does not create terminals.

Cross-platform validation of shells, IME input, PTYs, shortcuts, notifications, themes and installers remains incomplete. The previous README reported Linux demo tests: these do not establish current macOS or Windows verification. See [SECURITY_MODEL.md](SECURITY_MODEL.md) for the controls that are present and for the limits that are still open, and [PLAN.md](PLAN.md) for future proposals.

## 12. Development and distribution

**Release 0.3.20 published, 26 November 2026.** Checked the local upgrade from 0.3.19, the Windows and macOS ARM64 packages and the SHA-256 checksums of the public assets. For shortcuts pinned with the previous ID, see section 2.3. [Release and SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.20) · [Windows x64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787767504) · [macOS ARM64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787772253)

**Release 0.3.19 published, 25 November 2026.** Adds an explicit identity and ICO resource to the Windows taskbar button. [Release and SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.19) at commit `6b77a70d018eeaa59ad64ffc63f913baea5e4b37`; [Windows 45595863728](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45595863728) and [macOS ARM64 45597077290](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45597077290) passed. Windows: 613 tests/5 skipped, PowerShell 5.1/7, native icon probe, installer/portable and upgrade verified. macOS: build and real DMG/ZIP smoke. Portable also tested on local Windows. Four packages and two manifests downloaded again, SHA-256 and six public URLs verified; source ZIP/TAR compared with 224 Git files. No distribution signing or notarization; Linux, Intel macOS and existing personal pinned shortcut icons unverified. Details in the [plan](PLAN.md).

**Release 0.3.18 published, 23 November 2026.** Fit 0.11, web-links 0.12 and React/ReactDOM 19.3.1 are included in the [release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.18) at `16d87d7c0c9944424870f572dcdc3907232483c3`, with Electron 45.4.1. [Windows 45228957575](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228957575) and [macOS ARM64 45228965581](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228965581) succeeded; the notes record package smoke, terminal geometry and verified checksums. Attached are Windows x64 installer/portable, macOS ARM64 DMG/ZIP and two SHA-256 manifests. Checks ran on GitHub runners: no distribution signing or notarization, no Linux or Intel macOS package and no new visual checks on personal machines. The subsequent [PR #26](https://github.com/gloutchov/Plancia-Comandi/pull/26), integrated on 24 November, updates only the toolchain to Vitest 5.1.1; the release version and packages are unchanged. Details in the [plan](PLAN.md).

For M37, `node scripts/smoke-macos-prebuild.mjs .` copies only the terminal dependency into an isolated fixture, reproduces helper mode 0644, runs the actual postinstall without a compiler and checks a real Electron/Node PTY with a synthetic marker. It retains evidence in the temporary directory and uses no personal profile or shell.

After `npm run build`, `node scripts/smoke-multiline-paste.mjs .` checks the real renderer/xterm with an external synthetic bridge and clipboard: confirmation/cancellation, immediate Edit acknowledgment, native/context/keyboard paste, bracketed paste, text drop, focus, IT/EN, both themes and three desktop sizes. An optional third argument points to `app.asar` to test the packaged renderer. No personal shell, clipboard or preferences are used. The existing manual packaging workflows run this regression after building; release 0.3.18 results are documented in Windows run `45228957575` cited above.

**C33 published, 20 November 2026 — release 0.3.13 (M34/M35 absorbed).** Installed name **Plancia Comandi**, official Windows ICO and initial system language, preserving overrides and preferences. Commit `6bab754c79ced9e530e73e30f8bca59fd55c4ffc`, annotated `milestone/C33` and `v0.3.13` tags, [release 0.3.13](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13), ID `453136648`, published at 21:17:23 (Europe/Rome). [Windows 44792620689](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44792620689): 513 tests/4 skipped, PowerShell 5.1/7 and 0.3.1 upgrade/removal verified. macOS ARM64: 514 tests/3 skipped, eight first launches, upgrade and final package smoke passed. Four binaries without a distribution signing certificate and two SHA-256 manifests downloaded and compared; six public URLs HTTP 200, source archives match all 199 Git files. M33 branch removed. Native Windows visual checks explicitly deferred and disclosed in the notes; Linux, Intel macOS and Gatekeeper on quarantined downloads unverified. Details in the [plan](PLAN.md).

**C31 published, 20 November 2026 — release 0.3.12.** Draggable macOS top bar; Reload, Force Reload and DevTools removed from the menu; immediate IT/EN menu updates with preferences. Commit `eb038ff2fed3e02c195a6e88e83f03dc9c9f48a0`, annotated `milestone/C31` and `v0.3.12` tags, [release 0.3.12](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.12), ID `452884831`, published at 16:56:54 (Europe/Rome). Windows [44763826255](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44763826255): 491 tests/4 skipped, PowerShell 5.1/7, 194 terminal and eight chrome scenarios; unpacked, portable and installed apps verified. macOS: 492 tests/3 skipped, eight ASAR scenarios, full smoke, fuses, startup failures, ZIP/DMG outside checkout and SHA-256. Four unsigned binaries and two manifests downloaded and compared with local files; after publication IDs, sizes and digests unchanged, six public URLs HTTP 200. Source ZIP/TAR match all 191 Git files. M31 branch removed locally and remotely. Native macOS restoration and external displays not separately verified; Windows tested on the runner, Intel macOS/Linux and Gatekeeper on quarantined downloads not verified. Details in the [plan](PLAN.md).

**C29 published, 20 November 2026 — release 0.3.11, M30 absorbed.** Corrected terminal scrolling and display area; selecting a visible pane preserves position, size and title, with a 2 px internal active outline. Commit `023b93414489bd2facdb124d56617ee0faf0600a`, successful [Windows 44728165795](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44728165795): 474 tests/4 POSIX skips, PowerShell 5.1/7, 194 renderer checks, fuses and unpacked/portable/installed-app smoke. macOS ARM64: local suite 475/3 skips, 194 source and 194 ASAR checks, native build and smoke of final DMG/ZIP. Annotated `milestone/C29` and `v0.3.11` tags, remote main and [release 0.3.11](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.11) verified. Four packages without certificate signing and two SHA-256 manifests downloaded again and compared with digests; six public links HTTP 200. Source ZIP/TAR match the tag’s 187 Git files. M29 branch removed locally and remotely. Windows verified on the runner; physical mouse/trackpad, real Codex CLI, Linux, Intel macOS and Gatekeeper on quarantined downloads not separately documented. Details and limits in the [plan](PLAN.md).

**C28 published, 19 November 2026 — release 0.3.10.** Session and view changes preserve the same terminal, with ordered snapshot and concurrent output. Commit `593394a79aadd0e5e33a9acc25962a99f421fc72`, [Windows 44544442665](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544442665) and [macOS ARM64 44544449320](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544449320) verified. Windows: 474 tests passed/4 POSIX skips, PowerShell 5.1/7 and unpacked/portable/installed app; macOS: native build/smoke of unpacked/DMG/ZIP. The final portable also passed local Windows smoke with a synthetic profile. Four unsigned packages and two SHA-256 manifests in the [published release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.10), downloaded again and compared with verified digests. Checks and limits in the [plan](PLAN.md).

**C18 published, 18 November 2026 — release 0.3.9.** Commit `f505304b1a5481cc027fe98f47c78d0069124fbf` is verified by [Windows 44317474733](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44317474733) and [macOS ARM64 44317480834](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44317480834). Windows: 470 tests passed/4 skipped, PowerShell 5.1/7, installer, portable and installed app; macOS: native build/smoke of unpacked, DMG and ZIP. Failure probes are 12 on Windows and 3 on macOS, all exiting with 1; the dialog call is intercepted without visual verification. Unsigned packages and both manifests are in the [published release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.9).

**C9 completed, 16 November 2026 — release 0.3.7.** All 16 inbound channels accept only the app window, its main frame and the exact expected document URL; missing, disposed or foreign frames and invalid payloads are rejected. Chromium permissions are denied for both checks and requests; native copy/paste and notifications continue through main. macOS suite: 378 tests passed, 2 native PowerShell tests skipped; build passed. Extracted ZIP and read-only ARM64 DMG: inspection and live smoke with profiles isolated before main, negative IPC, CSP, navigation/popup and denied permissions. [Windows run 43823173153](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43823173153) at commit `3c3fb5efef8053df0514b44ef32f85ee723b0077` is green, including portable and installed. C9 is published in [release 0.3.7](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.7). Details in the [plan](PLAN.md).

**C8 completed, 15 November 2026 — release 0.3.6.** Preferences saved using atomic replacement and `.bak` recovery; blocked reading or failed saves leave changes usable only for the session, with IT/EN warnings. Local diagnostics retain only static events and allowlisted codes/operations, without raw messages, stacks, paths or contents. macOS suite: 340 tests passed, 2 native PowerShell tests skipped. [Windows run 43739270116](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43739270116) passed 339 tests, with 3 POSIX cases skipped and 46 comparisons on each PowerShell 5.1/7 engine; inspection and unpacked/portable/installed smoke passed, including preference failure and recovery. Final ARM64 DMG/ZIP inspected and tested with profiles isolated before main, two languages, both themes and corrupt/oversized/blocked startups. [Release 0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6), four packages and two SHA-256 manifests published and downloaded again, bytes and digests verified; ZIP/TAR source archives match all 132 commit files. Main, checkpoint `milestone/C8` and tag `v0.3.6` verified at `7e8b91e71b7391fde256f3a2b6af5b7fde40284a`; milestone branch removed. Results and limits in the [plan](PLAN.md).

**C7 completed, 15 November 2026 — release 0.3.5.** Custom patterns run in a cancellable worker with a time budget. Invalid patterns are ignored; after timeout or unavailability all three custom lists are suspended and standard detection continues, with an IT/EN warning. Use **Settings → Reset timings** to clear the lists. macOS suite: 292 tests passed, 2 native PowerShell tests skipped; [Windows 43726467574](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43726467574): 294 tests passed without skips, including PowerShell 5.1/7 comparisons, and unpacked/portable/installed smoke. Final ARM64 DMG/ZIP inspected and tested with isolated profiles, IT/EN, both themes, fallback and recovery. [Release 0.3.5](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.5), four packages and two SHA-256 manifests published and downloaded again: bytes and digests verified. Checkpoint `milestone/C7` and tag `v0.3.5` at commit `641e129e76afe0cf0f6638ae456c70908a35bf95`; details and limits in the [plan](PLAN.md).

**C6 completed, 15 November 2026.** Vitest 5.1.0 replaces 3.2.4; electron-builder stays at 26.18.0. The minimatch 11.0.1 override is limited to previously vulnerable versions 7–11.0.0. Full audit goes from 9 findings to zero, production stays at zero; runtime dependencies and application bundles are unchanged. Version 0.3.4 unchanged, `milestone/C6` checkpoint published, no new release. [Windows run 43714263852](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43714263852) passed all 282 tests, including 46 cases per PowerShell engine, build, inspection and unpacked/portable/installed smoke; artifacts downloaded and SHA-256 verified. On macOS: 280 tests passed, 2 native PowerShell tests skipped, ARM64 DMG/ZIP inspection and smoke with isolated profiles. The landing with shells, including fish, is published and verified. Results and limits in the [plan](PLAN.md) and [security model](SECURITY_MODEL.md).

C14, 15 November 2026: 274 local tests passed and 2 native PowerShell tests skipped on macOS; 17 fish 4.9.3 comparisons passed. [Windows run 43697244486](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43697244486) passed 46 cases per engine, PowerShell 5.1.26100.33648 and 7.6.9, and checked the unpacked, portable and installed app. The read-only mounted DMG and extracted macOS ARM64 ZIP were inspected and tested outside the checkout, with profiles isolated before main. All six assets were downloaded again and compared with SHA-256 and GitHub digests; ZIP/TAR source archives match the released commit’s 118 files. This does not establish a personal Windows PC, Linux, Intel macOS or Gatekeeper check on quarantined downloads.

C5, 14 November 2026: 149 tests, build and documentation checks passed. [Windows run 43590402389](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43590402389) checked the unpacked, portable and installed app; final macOS packages were inspected and tested from the extracted ZIP and read-only mounted DMG, outside the checkout with isolated settings. All six release assets were downloaded again and checked with SHA-256. Windows checks ran on the GitHub runner; they do not establish a personal Windows PC test or Gatekeeper behavior for quarantined downloads.

```bash
npm test
npm run build
```

`npm test` runs Vitest, including real Node workers for custom patterns; it does not launch Electron or personal shells. Native PowerShell comparisons, when enabled, use only temporary fixtures and profiles. `npm run build` runs TypeScript checking and generates `dist/` and `dist-electron/`. There are no dedicated lint, typecheck or e2e commands. The GitHub Actions `package-windows.yml` workflow is manual only and does not publish a release. Both packaging workflows require the full approved commit SHA and expected version each time, without a release default; Windows uses `windows-2025`, macOS keeps `macos-15`. Pushes and pull requests do not start them. It is set up to use Node.js 24, build the commit named by `source_sha`, and check the unpacked executable, the portable executable and the silent install on the runner. The packaging step runs `node ../tooling/scripts/package-windows.mjs`: the options stay a JavaScript object and PowerShell does not receive `-c.*` or `--config.*`. Run `43086813880` stopped because those arguments were split; run `43096382710` did not start (`startup_failure`). The Windows package of release [v0.3.0](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.0) comes from run `43226304320`: the workflow checked the unpacked executable, the portable executable and the installed app. A personal trial on a Windows PC is not recorded. The `package-macos.yml` workflow is manual only, on the `macos-15` runner, and does not notarize. Run `43257940568` produced the Apple Silicon DMG and ZIP. On macOS, smoke tests and content inspection ran on the unpacked app, not on the DMG or ZIP. On macOS, `npm ci` runs postinstall, as described in the Installation chapter. Packaging-check debt is in [PLAN.md](PLAN.md). `npm run preview` shows only the renderer and does not replace the desktop window.

After verification, package on the intended OS using `npm run dist:mac`, `npm run dist:win` or `npm run dist:linux`; `npm run dist` selects the current platform. Files in `release/` start with `PlanciaComandi`. The Windows package identifier is `it.plancia.comandi.Desktop` with the historical NSIS GUID. Other platforms use `it.plancia.comandi`. The Windows/macOS executable is **Plancia Comandi** and Linux uses `plancia-comandi`. `node-pty` and `@xterm/headless` are unpacked from ASAR for runtime use. Linux uses `build/icon.png`; Windows uses the official ICO, also copied to `resources/icon.ico` for the window and taskbar button; macOS uses `build/icon.icns`. It has not been tested in person on Linux.

Before distributing, test the package outside the checkout, check that it contains no private data and generate SHA-256 for every artifact, for example `shasum -a 256 <artifact>` on macOS, `sha256sum <artifact>` on Linux or `Get-FileHash <artifact> -Algorithm SHA256` in PowerShell, replacing `<artifact>` with the actual path. Signing and notarization require an explicit process; these commands do not authorize them implicitly.

From 0.3.9 source, the following variables work only outside a package (`app.isPackaged` false). In packages DevTools is also disabled in the menu, and variables are ignored without creating directories. `PLANCIA_DIAG_STARTUP=1` and `PLANCIA_DIAG_DIR` enable tracing only in development; they are not a diagnostic option for a distributed package. Development-only variables: `PLANCIA_DEVTOOLS=1` opens DevTools; in demo mode `PLANCIA_SHOT_DIR` enables screenshot writes and `PLANCIA_SHOT_EXIT=1` quits after capture. Legacy aliases `MOLO_DEVTOOLS`, `MOLO_SHOT_DIR`, `MOLO_SHOT_EXIT` also exist. Screenshots include visible content and the output path is not confined: use only authorized test directories and terminals without private data. Capture also changes the saved theme.

Smoke sets HOME, appData, userData and sessionData before main through a loopback debugger; it uses no personal profiles, credentials or real clipboard. From 0.3.7 it adds negative IPC/CSP and permission checks. To test both macOS formats after build and packaging: `node scripts/smoke-macos-formats.mjs release . 0.5.1`. It extracts ZIP, mounts DMG read-only, inspects and launches both outside the checkout, then unmounts the volume. Temporary files remain for review. The existing Windows workflow runs the same smoke on unpacked, portable and installed apps; the manual macOS workflow now includes DMG and ZIP, with no remote run when local checks are equivalent.

On Windows, closing a terminal runs `taskkill /T /F` on the shell tree and then closes the PTY with `conpty.dll` and `OpenConsole.exe` outside the ASAR. Inspection compares the SHA-256 of those two files with the checkout prebuild. To check an existing build, use `node scripts/inspect-package.mjs <resources-directory> <built-checkout> <version>` and, with Node.js 24, `node scripts/smoke-package.mjs <executable> <version> release` on the binary with the fuses on. The `full` path, with `--inspect-brk`, stays on the twin copied before the flip. Run the smoke test on the target OS: it creates temporary preferences and shells, checks the bridge, PTY, views, languages and themes, and terminates its test processes. It does not use a real AI CLI or the existing clipboard. Local temporary files remain until cleanup is approved. It does not configure signing or notarization. Review and distribution rules are in [AGENTS.md](AGENTS.md); structure in [MAP.md](MAP.md); license in [LICENSE](LICENSE).

Preview the landing from the checkout: `npm run check:site`, then `npm run preview:site` and open `http://127.0.0.1:4174/Plancia-Comandi/`. Stop the server with Ctrl+C. Electron does not need to be launched.

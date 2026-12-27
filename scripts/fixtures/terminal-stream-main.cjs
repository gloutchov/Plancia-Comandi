const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const [project, root, port] = process.argv.slice(2)
for (const [name, dir] of Object.entries({ home: 'home', appData: 'app-data', userData: 'user-data', sessionData: 'session-data' })) {
  app.setPath(name, path.join(root, dir))
}
app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1')
app.commandLine.appendSwitch('remote-debugging-port', port)
const query = '\x1b[c\x1b]10;?\x07\x1b]11;?\x1b\\'
// Geometry/focus smoke also covers a full grid and a session outside that grid.
const sessionCount = process.argv[5] === '5' ? 5 : 3
// External M31 fixture only: native chrome and position evidence, never packaged.
const windowChrome = ['window-chrome', 'window-chrome-hidden'].includes(process.argv[6])
const [major, minor, patch] = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8')).version.split(/[.-]/).map(Number)
const orderedSnapshots = major > 0 || minor > 6 || (minor === 6 && patch >= 1)
const statusFreshness = orderedSnapshots && process.argv[6] === 'status-freshness'
const showWithoutActivation = statusFreshness || process.argv[6] === 'terminal-geometry'
let revision = 0
let evaluationSequence = 0
let heartbeat
let savedSnapshot
const firstOutputAt = Date.now() - 1500

const sessions = Array.from({ length: sessionCount }, (_, i) => i + 1).map(index => ({
  id: `00000000-0000-4000-8000-00000000000${index}`, index, name: `Synthetic ${index}`,
  autoName: false, shellId: 'synthetic', labelKey: process.platform === 'win32' ? 'shellPowershell' : 'shellZsh',
  cwd: statusFreshness && index === 2 ? path.join(root, 'synthetic', 'long-workspace-folder', 'project-with-a-long-name') : root,
  pid: null, phase: 'idle', reason: 'quiet', badge: false, exitCode: null, createdAt: 0,
}))
let settings = {
  locale: 'it', theme: 'dark', layout: 'single', fontSize: 13,
  caffeine: false, notifyDesktop: false, notifyBadge: false, showReasons: false,
  lastShellId: 'synthetic', lastCwd: root, status: {},
}
const streams = new Map(sessions.map(s => [s.id, { seq: 1, data: `READY ${s.index}\r\n${query}` }]))
const writes = []
const subscriptions = []
const resizes = []
let clipboard = { text: 'synthetic paste', image: null, delayMs: 0 }
const clipboardReads = { text: 0, image: 0, returned: 0 }
const editResults = []
const editStarted = new Map()
let win
function publishSessions() {
  const snapshot = { revision: ++revision, sessions }
  win.webContents.send('probe:sessions', orderedSnapshots ? snapshot : sessions)
  return structuredClone(snapshot)
}
function evaluateSessions(ageMs = 0, phase = 'idle') {
  for (const session of sessions) {
    session.phase = phase
    session.reason = phase === 'busy' ? 'title-busy' : 'quiet'
    session.evaluation = { sequence: ++evaluationSequence, evaluatedAt: Date.now() - ageMs,
      monotonicMs: Math.max(0, performance.now() - ageMs), lastOutputAt: session.index === 1 ? firstOutputAt : null }
  }
  return publishSessions()
}
ipcMain.handle('probe:freshness', (_event, action) => {
  if (!statusFreshness) return
  if (action === 'resume') {
    clearInterval(heartbeat)
    evaluateSessions()
    heartbeat = setInterval(evaluateSessions, 250)
  } else if (action === 'pause') {
    clearInterval(heartbeat)
    savedSnapshot = publishSessions()
  } else if (action === 'duplicate-evaluation') {
    publishSessions()
  } else if (action === 'expired') {
    evaluateSessions(5000, 'busy')
  } else if (action === 'late' && savedSnapshot) {
    win.webContents.send('probe:sessions', savedSnapshot)
  }
})
ipcMain.handle('probe:boot', () => ({
  platform: process.platform, home: root, version: 'fixture', demo: false, systemDark: true,
  settings, sessions, sessionRevision: revision, ...(statusFreshness ? { statusStaleAfterMs: 1800, statusClockMs: performance.now() } : {}),
  shells: [], limits: { maxSessions: 12, maxPasteChars: 200000, maxDroppedFiles: 100, maxPathChars: 32768 },
}))
ipcMain.handle('probe:subscribe', (_event, id) => {
  subscriptions.push(id)
  return streams.get(id) ?? { seq: 0, data: '' }
})
ipcMain.on('probe:write', (_event, id, data) => writes.push({ id, data }))
ipcMain.on('probe:resize', (_event, id, cols, rows) => resizes.push({ id, cols, rows }))
ipcMain.handle('probe:settings', (_event, patch) => {
  settings = { ...settings, ...patch }
  win.webContents.send('probe:settings', settings)
  return settings
})
ipcMain.handle('probe:report', () => ({ writes, subscriptions, resizes, clipboardReads, editResults }))
ipcMain.handle('probe:clipboard-set', (_event, value) => {
  clipboard = { text: String(value.text ?? '').slice(0, 200000), image: value.image ?? null, delayMs: Math.min(1000, Math.max(0, Number(value.delayMs) || 0)) }
})
ipcMain.handle('probe:clipboard-text', async () => {
  clipboardReads.text += 1
  const snapshot = clipboard
  if (snapshot.delayMs) await new Promise(resolve => setTimeout(resolve, snapshot.delayMs))
  clipboardReads.returned += 1
  return snapshot.text
})
ipcMain.handle('probe:clipboard-image', () => { clipboardReads.image += 1; return clipboard.image })
ipcMain.handle('probe:edit', (_event, value) => {
  editStarted.set(value.id, Date.now())
  win.webContents.send('probe:edit', { command: 'paste', id: value.id, accelerator: value.accelerator === true })
})
ipcMain.on('probe:edit-result', (_event, value) => {
  editResults.push({ id: value.id, handled: value.handled, elapsedMs: Date.now() - editStarted.get(value.id), imageReads: clipboardReads.image, textReturns: clipboardReads.returned })
  editStarted.delete(value.id)
})
ipcMain.handle('probe:name', (_event, id, name) => {
  const session = sessions.find(session => session.id === id)
  if (session) session.name = String(name).slice(0, 80)
  publishSessions()
})
ipcMain.handle('probe:process-warning', (_event, value) => {
  for (const session of sessions) session.processDetectionUnavailable = value === true
  publishSessions()
})
ipcMain.handle('probe:emit', (_event, id, data) => {
  const stream = streams.get(id)
  stream.data += data
  stream.seq += 1
  win.webContents.send('probe:data', { id, seq: stream.seq, data })
})
ipcMain.handle('probe:remove', (_event, id) => {
  const index = sessions.findIndex(s => s.id === id)
  if (index >= 0) sessions.splice(index, 1)
  publishSessions()
})
app.whenReady().then(async () => {
  if (showWithoutActivation && process.platform === 'darwin') app.dock.hide()
  win = new BrowserWindow({
    width: 1280, height: 820, show: !showWithoutActivation && process.argv[6] !== 'window-chrome-hidden',
    ...(windowChrome ? { minWidth: 860, minHeight: 560 } : {}),
    ...(windowChrome && process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'terminal-stream-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false,
    },
  })
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  win.webContents.session.setPermissionCheckHandler(() => false)
  if (windowChrome) {
    const positions = []
    const record = () => {
      if (win.isDestroyed()) return
      positions.push({ bounds: win.getBounds(), minimized: win.isMinimized(), maximized: win.isMaximized(), fullscreen: win.isFullScreen() })
      if (positions.length > 1000) positions.shift()
      fs.writeFileSync(path.join(root, 'native-window.json'), JSON.stringify(positions, null, 2))
    }
    for (const event of ['move', 'resize', 'minimize', 'restore', 'enter-full-screen', 'leave-full-screen']) win.on(event, record)
    record()
  }
  await win.loadFile(path.join(project, 'dist', 'index.html'))
  if (showWithoutActivation) win.showInactive()
})
app.on('window-all-closed', () => app.quit())

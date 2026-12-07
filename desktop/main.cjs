const { app, BrowserWindow, dialog, shell } = require('electron')
const fs = require('fs')
const path = require('path')
const { startDashboardServer } = require('./serveDashboard.cjs')

let server

function dashboardDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'dashboard')
  return path.join(__dirname, 'dashboard')
}

async function createWindow() {
  const root = dashboardDir()
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error(`Dashboard files are missing (${root})`)
  }

  const started = await startDashboardServer(root)
  server = started.server

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#000000',
    title: 'Weather Bot Paper',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(started.url)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(target)) shell.openExternal(target)
    }
  })

  await win.loadURL(started.url)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  app.whenReady().then(createWindow).catch((err) => {
    dialog.showErrorBox('Weather Bot Paper', err && err.message ? err.message : String(err))
    app.quit()
  })

  app.on('window-all-closed', () => {
    if (server) server.close()
    app.quit()
  })
}

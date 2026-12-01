const { app, BrowserWindow, ipcMain, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

let mainWindow
const whatsAppProcesses = new Map()

function isSafeAccountId(accountId) {
  return typeof accountId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(accountId)
}

function findSupportedBrowser() {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files'
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const localAppData = process.env.LOCALAPPDATA || ''
  const candidates = [
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ]

  return candidates.find((candidate) => fs.existsSync(candidate))
}

function openWhatsAppBrowser(accountId, accountLabel) {
  if (!isSafeAccountId(accountId)) {
    throw new Error('Некорректный идентификатор аккаунта')
  }

  const browserPath = findSupportedBrowser()
  if (!browserPath) {
    throw new Error('Установите Microsoft Edge или Google Chrome, чтобы открыть WhatsApp Web')
  }

  const profileDirectory = path.join(
    app.getPath('userData'),
    'whatsapp-profiles',
    accountId,
  )
  fs.mkdirSync(profileDirectory, { recursive: true })

  const safeLabel = typeof accountLabel === 'string' && /^WhatsApp \d+$/.test(accountLabel)
    ? accountLabel
    : 'WhatsApp'
  const child = spawn(browserPath, [
    `--user-data-dir=${profileDirectory}`,
    '--profile-directory=Default',
    '--no-first-run',
    '--app=https://web.whatsapp.com/',
    `--app-name=${safeLabel}`,
  ], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  })
  whatsAppProcesses.set(accountId, child)
  child.on('error', (error) => console.error('Не удалось открыть браузер для WhatsApp:', error))
  child.once('exit', () => {
    if (whatsAppProcesses.get(accountId) === child) whatsAppProcesses.delete(accountId)
  })
  child.unref()

  return { opened: true }
}

function openExternalHttps(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') void shell.openExternal(url.toString())
  } catch {
    // Invalid or non-HTTPS destinations are ignored.
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    title: 'MOMENTUM',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalHttps(url)
    return { action: 'deny' }
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = undefined
  })
}

ipcMain.handle('whatsapp:open-session', (event, accountId, accountLabel) => {
  if (!mainWindow || event.sender.id !== mainWindow.webContents.id) {
    throw new Error('Запрос не разрешён')
  }
  return openWhatsAppBrowser(accountId, accountLabel)
})

ipcMain.handle('whatsapp:remove-session', async (event, accountId) => {
  if (!mainWindow || event.sender.id !== mainWindow.webContents.id) {
    throw new Error('Запрос не разрешён')
  }
  if (!isSafeAccountId(accountId)) throw new Error('Некорректный идентификатор аккаунта')

  const profileRoot = path.resolve(app.getPath('userData'), 'whatsapp-profiles')
  const profileDirectory = path.resolve(profileRoot, accountId)
  if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
    throw new Error('Недопустимый путь профиля аккаунта')
  }

  const child = whatsAppProcesses.get(accountId)
  if (child?.pid && process.platform === 'win32') {
    await new Promise((resolve) => {
      const killer = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      })
      killer.once('error', resolve)
      killer.once('exit', resolve)
    })
  } else if (child && !child.killed) {
    child.kill('SIGTERM')
  }
  whatsAppProcesses.delete(accountId)
  fs.rmSync(profileDirectory, { recursive: true, force: true })
  return { removed: true }
})


app.whenReady().then(() => {
  app.setAppUserModelId('com.momentum.workspace')
  createMainWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

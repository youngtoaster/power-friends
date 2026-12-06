const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

app.setAppUserModelId('com.powerfriends.game');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
let mainWindow = null;

function resolveDistFile(requestUrl) {
  const distRoot = path.join(__dirname, 'dist');
  const parsed = new URL(requestUrl);
  let relPath = decodeURIComponent(parsed.pathname);
  if (relPath === '/' || relPath === '') relPath = '/index.html';
  const candidate = path.normalize(path.join(distRoot, relPath));
  if (!candidate.startsWith(distRoot)) {
    return path.join(distRoot, 'index.html');
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  return path.join(distRoot, 'index.html');
}

function createWindow() {
  const icoPath = path.join(__dirname, 'build/icon.ico');
  const pngPath = path.join(__dirname, 'build/icon.png');
  const iconPath = fs.existsSync(icoPath) ? icoPath : fs.existsSync(pngPath) ? pngPath : undefined;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 540,
    backgroundColor: '#10172a',
    title: 'POWER FRIENDS',
    icon: iconPath,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  if (!isDev) {
    Menu.setApplicationMenu(null);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadURL('app://powerfriends/index.html');
  }
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const targetPath = resolveDistFile(request.url);
    return net.fetch(pathToFileURL(targetPath).href);
  });

  ipcMain.on('pf-quit', () => {
    app.quit();
  });

  ipcMain.on('pf-toggle-fullscreen', () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

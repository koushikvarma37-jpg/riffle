import { app, BrowserWindow, ipcMain, net, protocol, safeStorage, screen, session, shell } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../server/core.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = join(here, '..', 'dist');
const HOME = 'app://riffle/';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const LOCAL = app.isPackaged ? "" : " http://127.0.0.1:*";
const CSP = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob: https://huggingface.co https://*.hf.space${LOCAL}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`;

// Electron's own network stack follows Windows proxy and certificate settings.
globalThis.fetch = (url, init) => net.fetch(String(url), init);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
let win = null;

async function serve(request) {
  const url = new URL(request.url);
  if (url.host !== 'riffle') return new Response('Not found', { status: 404 });
  // No server key ships with the app. It only ever uses the key typed into Settings.
  if (url.pathname.startsWith('/api/')) return handle(request, app.isPackaged ? {} : { OPENROUTER_BASE: process.env.OPENROUTER_BASE, SPACE_IMAGE: process.env.SPACE_IMAGE, SPACE_BACKUP: process.env.SPACE_BACKUP, SPACE_PHOTO: process.env.SPACE_PHOTO, SPACE_PAIR: process.env.SPACE_PAIR });
  let path = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (url.pathname === '/') path = join(dist, 'index.html');
  if (!path.startsWith(dist + sep)) return new Response('Not found', { status: 404 });
  try {
    return new Response(await readFile(path), { headers: { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'content-security-policy': CSP } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

const keyFile = () => join(app.getPath('userData'), 'keys.bin');
const trusted = (e) => e.senderFrame?.url.startsWith(HOME);
ipcMain.handle('keys:read', async (e) => {
  if (!trusted(e)) return null;
  try {
    return JSON.parse(safeStorage.decryptString(await readFile(keyFile())));
  } catch {
    return { own: '', pass: '', hf: '' };
  }
});
ipcMain.handle('keys:write', async (e, keys) => {
  if (!trusted(e)) return;
  if (!safeStorage.isEncryptionAvailable()) throw new Error('The system could not encrypt the key.');
  await writeFile(keyFile(), safeStorage.encryptString(JSON.stringify({ own: String(keys?.own ?? ''), pass: '', hf: String(keys?.hf ?? '') })));
});
ipcMain.on('chrome:ink', (e, dark) => {
  if (trusted(e) && process.platform === 'win32') win?.setTitleBarOverlay({ color: '#00000000', symbolColor: dark ? '#F8F6EA' : '#142E2A', height: 38 });
});

function open() {
  const room = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1320, room.width - 40), height: Math.min(900, room.height - 30), minWidth: 420, minHeight: 640, show: false, title: 'Riffle', backgroundColor: '#A9D3E2',
    icon: join(here, 'icon.ico'), autoHideMenuBar: true, titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#142E2A', height: 38 },
    webPreferences: { preload: join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => (win = null));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(openrouter\.ai|huggingface\.co)\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
  win.loadURL(HOME);
}
app.on('second-instance', () => { if (win) { win.isMinimized() && win.restore(); win.focus(); } });
app.setAppUserModelId('com.koushik.riffle');
app.whenReady().then(() => {
  // Development on Linux without a keyring only. Windows always encrypts.
  if (!app.isPackaged && process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true);
  protocol.handle('app', serve);
  session.defaultSession.setPermissionRequestHandler((_w, kind, done) => done(kind === 'fullscreen' || kind === 'persistent-storage'));
  // The page's address is app://riffle, which some servers do not recognise as a website.
  // For the free Wan 2.2 servers only, leave that address out and accept the answer.
  const urls = ['https://huggingface.co/*', 'https://*.hf.space/*', ...(app.isPackaged ? [] : ['http://127.0.0.1/*'])];
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls }, (d, done) => {
    const h = { ...d.requestHeaders };
    for (const k of Object.keys(h)) if (k.toLowerCase() === 'origin') delete h[k];
    done({ requestHeaders: h });
  });
  session.defaultSession.webRequest.onHeadersReceived({ urls }, (d, done) => {
    const h = Object.fromEntries(Object.entries(d.responseHeaders ?? {}).filter(([k]) => !/^access-control-allow-/i.test(k)));
    h['access-control-allow-origin'] = ['app://riffle'];
    h['access-control-allow-credentials'] = ['true'];
    h['access-control-allow-headers'] = ['authorization, content-type, x-gradio-user, x-zerogpu-token, x-zerogpu-uuid'];
    h['access-control-allow-methods'] = ['GET, POST, OPTIONS'];
    done(d.method === 'OPTIONS' ? { responseHeaders: h, statusLine: 'HTTP/1.1 204 No Content' } : { responseHeaders: h });
  });
  open();
});
app.on('window-all-closed', () => app.quit());

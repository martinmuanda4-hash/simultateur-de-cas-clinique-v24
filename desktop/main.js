/* MEDIC'S – application ordinateur (Electron). Tout fonctionne sans Internet ; mise à jour automatique quand le réseau revient. */
const { app, BrowserWindow, shell, Menu } = require("electron");
const path = require("path");
const fs = require("fs");
const { startServer, syncFromRemote } = require("./localserver.js");

const config = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8")); } catch (e) { return {}; } })();
const PORT = 47321; // port fixe : la progression (stockage local) est liée à l'adresse
let win;

async function createWindow() {
  const bundledDir = path.join(__dirname, "app");
  const overlayDir = path.join(app.getPath("userData"), "site");
  const { port } = await startServer({ bundledDir, overlayDir, site: config.site, port: PORT });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1200, height: 860, minWidth: 380, minHeight: 600, backgroundColor: "#070b14", autoHideMenuBar: true,
    icon: path.join(bundledDir, "icons", "icon-512.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadURL("http://127.0.0.1:" + port + "/index.html");
  // Les liens vers d'autres sites s'ouvrent dans le navigateur.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  // Mise à jour discrète : si une version plus récente est en ligne, on la télécharge puis on recharge.
  syncFromRemote({ site: config.site, bundledDir, overlayDir })
    .then((updated) => { if (updated && win && !win.isDestroyed()) win.webContents.reloadIgnoringCache(); })
    .catch(() => { /* hors ligne : on garde la version installée */ });
}

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
  app.on("window-all-closed", () => app.quit());
}

/**
 * The apps' icons: Rei, as on the page's tab icon (web/favicon.ico), whose largest picture is icon/rei.png at eight times its size, on
 * a clear background. Run by Electron before an app is packed: it draws the icons in a window that is never shown.
 *
 * - build/icon.png becomes the .exe's icon: Rei on her clear background, as on the page's tab.
 * - build/icon-mac.png is the Mac app's: Rei in the rounded square a Mac's icons are, in the blue of the game's windows, with the clear
 *   edge around it that they have, at the 1024 px a Mac asks for.
 * - android/…/ic_launcher_foreground.png is the Android app's: Rei in the middle two thirds, since a phone cuts its icons to a shape of
 *   its own and shows only those. The blue behind her is android/app/src/main/res/drawable/ic_launcher_background.xml.
 */
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PICTURE = path.join(HERE, '..', 'icon', 'rei.png');
const BUILD = path.join(HERE, '..', 'build');
// `inset`: how far from the edge she is drawn. `square`: what is behind her and cuts her off, with Apple's measures: 824 px in the
// middle of 1024. 432 is the size of an Android icon on the sharpest screens (108 dp at four pixels a dp).
const ICONS = [
  { size: 256, inset: 0, out: path.join(BUILD, 'icon.png') },
  { size: 1024, inset: 100, square: { inset: 100, radius: 185 }, out: path.join(BUILD, 'icon-mac.png') },
  { size: 432, inset: 72, out: path.join(HERE, '..', '..', 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi', 'ic_launcher_foreground.png') },
];
const BLUE = ['#0b1c46', '#0d3f86']; // of the game's windows, from top to bottom (web/style.css)

app.disableHardwareAcceleration();
app.dock?.hide(); // a Mac: nothing of this is shown, not in the Dock either
app.whenReady().then(async () => {
  try {
    if (!fs.existsSync(PICTURE)) throw new Error(`No icon picture at ${PICTURE}.`);
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true, webSecurity: false } });
    await win.loadURL('about:blank');
    const draw = ({ size, inset, square = null }) => win.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(pathToFileURL(PICTURE).href)};
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: ${size}, height: ${size} });
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      const square = ${JSON.stringify(square)};
      if (square) {
        const side = ${size} - 2 * square.inset;
        const blue = g.createLinearGradient(0, square.inset, 0, square.inset + side);
        blue.addColorStop(0, '${BLUE[0]}');
        blue.addColorStop(1, '${BLUE[1]}');
        g.beginPath();
        g.roundRect(square.inset, square.inset, side, side, square.radius);
        g.clip();
        g.fillStyle = blue;
        g.fillRect(0, 0, ${size}, ${size});
      }
      g.drawImage(img, ${inset}, ${inset}, ${size - 2 * inset}, ${size - 2 * inset});
      return c.toDataURL('image/png');
    })()`);
    for (const icon of ICONS) {
      const data = await draw(icon);
      fs.mkdirSync(path.dirname(icon.out), { recursive: true });
      fs.writeFileSync(icon.out, Buffer.from(data.split(',')[1], 'base64'));
      console.log(`[make-icon] ${icon.out}`);
    }
    app.exit(0);
  } catch (error) {
    console.error(`[make-icon] ${error.message}`);
    app.exit(1);
  }
});

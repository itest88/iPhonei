// Exports the in-app logo and the Tizen launcher icon for one logo option.
// Usage: node branding/app-assets.js [option-number]   (default 1)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const n = +(process.argv[2] || 1);
const svg = fs.readFileSync(path.join(__dirname, 'src', `icon-${n}.svg`), 'utf8');
const app = path.join(__dirname, '..', 'app');
const word = size => `<div style="font-family:'Inter Display','Inter',sans-serif;font-weight:900;font-size:${size}px;letter-spacing:-0.02em;color:#fff;line-height:1">iPTV<span style="color:#FF2A3D">KSA</span></div>`;
const page = b => `<html><head><style>html,body{margin:0;background:transparent}</style></head><body>${b}</body></html>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  // header / splash logo: transparent, 1200x300
  await p.setViewportSize({ width: 1200, height: 300 });
  await p.setContent(page(`<div style="width:1200px;height:300px;display:flex;align-items:center;justify-content:center">
    ${svg.replace('<svg ', '<svg width="250" height="250" ')}<div style="width:40px"></div>${word(160)}</div>`));
  const box = await p.evaluate(() => { const r = document.body.firstElementChild; const kids = [...r.children]; const a = kids[0].getBoundingClientRect(), z = kids[2].getBoundingClientRect(); return { x: a.left, w: z.right - a.left }; });
  await p.screenshot({ path: path.join(app, 'img', 'logo.png'), omitBackground: true, clip: { x: Math.floor(box.x) - 4, y: 22, width: Math.ceil(box.w) + 8, height: 256 } });
  // Tizen TV launcher icon 512x423
  await p.setViewportSize({ width: 512, height: 423 });
  await p.setContent(page(`<div style="width:512px;height:423px;background:radial-gradient(400px 300px at 50% 30%,#3a0a10,#050507 70%);display:flex;flex-direction:column;align-items:center;justify-content:center">
    ${svg.replace('<svg ', '<svg width="230" height="230" ')}<div style="height:22px"></div>${word(74)}</div>`));
  await p.screenshot({ path: path.join(app, 'icon.png') });
  await b.close();
  console.log('app assets written for option', n);
})();

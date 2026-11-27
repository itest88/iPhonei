// Renders branding/src/icon-N.svg into PNG icons, wordmark lockups and a preview sheet.
// Usage: node branding/render.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dir = __dirname, src = path.join(dir, 'src'), out = path.join(dir, 'png');
fs.mkdirSync(out, { recursive: true });
const icons = [1, 2, 3, 4].map(n => fs.readFileSync(path.join(src, `icon-${n}.svg`), 'utf8'));
const word = (size, sub) => `
  <div style="font-family:'Inter Display','Inter',sans-serif;line-height:1">
    <div style="font-weight:900;font-size:${size}px;letter-spacing:-0.02em;color:#fff">iPTV<span style="color:#FF2A3D">KSA</span></div>
    ${sub ? `<div style="font-weight:500;font-size:${size * 0.22}px;letter-spacing:.42em;color:#9A9AA2;margin-top:${size * 0.12}px">MEDIA PLAYER</div>` : ''}
  </div>`;
const page = body => `<html><head><style>html,body{margin:0;background:transparent}</style></head><body>${body}</body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (let i = 0; i < 4; i++) {
    const n = i + 1;
    // square app icon, 1024px
    await p.setViewportSize({ width: 1024, height: 1024 });
    await p.setContent(page(`<div style="width:1024px;height:1024px">${icons[i].replace('<svg ', '<svg width="1024" height="1024" ')}</div>`));
    await p.screenshot({ path: `${out}/option-${n}-icon-1024.png`, omitBackground: true });
    // horizontal lockup, transparent + dark
    for (const [tag, bg] of [['transparent', 'transparent'], ['dark', '#000']]) {
      await p.setViewportSize({ width: 2400, height: 720 });
      await p.setContent(page(`<div style="width:2400px;height:720px;background:${bg};display:flex;align-items:center;justify-content:center;gap:70px">
        ${icons[i].replace('<svg ', '<svg width="440" height="440" ')}${word(250, true)}</div>`));
      await p.screenshot({ path: `${out}/option-${n}-logo-${tag}.png`, omitBackground: tag === 'transparent' });
    }
  }
  // preview sheet
  const cards = icons.map((s, i) => `
    <div style="background:#0E0E11;border:1px solid #222;border-radius:28px;padding:48px;display:flex;flex-direction:column;gap:40px">
      <div style="font:700 30px Inter;color:#FF2A3D">خيار ${i + 1}</div>
      <div style="display:flex;align-items:center;gap:36px">${s.replace('<svg ', '<svg width="220" height="220" ')}${word(110, true)}</div>
    </div>`).join('');
  await p.setViewportSize({ width: 2000, height: 900 });
  await p.setContent(page(`<div style="background:#000;padding:60px;display:grid;grid-template-columns:1fr 1fr;gap:40px;width:1880px">${cards}</div>`));
  await p.screenshot({ path: `${out}/preview-all.png`, fullPage: true });
  await b.close();
})();

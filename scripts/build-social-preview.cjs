// Render a typography/logo composition, not a runtime screenshot of private invitations.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    // Peony theme (2026-12). The cut-outs are inlined as data URIs because a
    // setContent document has no origin to load repository files from.
    const art = (name) => `data:image/webp;base64,${fs.readFileSync(path.resolve(__dirname, '../assets/media/site', name)).toString('base64')}`;
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#f8b4c6;color:#4a0822;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;display:grid;place-items:center;position:relative;overflow:hidden}
      main{position:relative;text-align:center;width:640px;height:520px;margin-top:110px;border-radius:320px 320px 0 0;background:#fff;box-shadow:0 30px 60px -36px #5a0a2b;display:flex;align-items:center;justify-content:center;flex-direction:column;padding-bottom:30px}
      .icon{width:84px;height:84px;border-radius:50%;background:#b3124a;display:grid;place-items:center;margin-bottom:26px;color:#fff}
      svg{width:46px;height:46px}h1{font-size:60px;letter-spacing:-2.5px;margin:0;font-weight:900;line-height:1.2;color:#5a0a2b}p{margin:18px 0 0;font-size:28px;letter-spacing:-.6px;font-weight:600;color:#6b2840}
      img{position:absolute}.l{left:-70px;bottom:-60px;width:420px}.r{right:-70px;bottom:-60px;width:420px;transform:scaleX(-1)}.c{right:-20px;top:-20px;width:230px}.b{left:60px;top:40px;width:150px;transform:rotate(-18deg)}
    </style><img class="c" src="${art('peony-corner.webp')}"><img class="b" src="${art('peony-bud.webp')}"><main><div class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg></div><h1>Invitation Studio</h1><p>작은 초대, 소중한 순간.</p></main><img class="l" src="${art('peony-bloom.webp')}"><img class="r" src="${art('peony-bloom.webp')}"></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.resolve(__dirname, '../assets/media/social-preview-v2.png') });
    console.log('Rendered 1200×630 social-preview-v2.png');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

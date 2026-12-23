// Render a typography/logo composition, not a runtime screenshot of private invitations.
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#ffffff;color:#1f1a1c;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;display:grid;place-items:center}
      main{text-align:center;width:1080px;height:510px;border:1px solid #ece5e7;border-radius:28px;background:#faf3f5;display:flex;align-items:center;justify-content:center;flex-direction:column}
      .icon{width:88px;height:88px;border-radius:50%;background:#5a0a2b;display:grid;place-items:center;margin-bottom:28px;color:#fff}
      svg{width:48px;height:48px}h1{font-size:66px;letter-spacing:-2.5px;margin:0;font-weight:800;line-height:1.2}p{margin:20px 0 0;font-size:28px;letter-spacing:-.6px;color:#6a5f63}
    </style><main><div class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg></div><h1>Invitation Studio</h1><p>작은 초대, 소중한 순간.</p></main></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.resolve(__dirname, '../assets/media/social-preview-v3.png') });
    console.log('Rendered 1200×630 social-preview-v3.png');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

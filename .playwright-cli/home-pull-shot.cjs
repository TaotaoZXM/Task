const { chromium } = require('/Users/xiaoming/.workbuddy/binaries/node/versions/22.22.2-6/lib/node_modules/@playwright/cli/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });
  const out = '/Users/xiaoming/Projects/Task/.playwright-cli';
  await page.goto('http://127.0.0.1:8896/task/demo', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('goto:', e.message));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.showScreen && window.showScreen('home'));
  await page.waitForTimeout(900);
  const info = await page.evaluate(() => {
    const pull = document.querySelector('#homeScreen .hm-pull');
    const cards = [...document.querySelectorAll('#homeScreen .hm-mc')].map(e => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return { x: Math.round(r.x), w: Math.round(r.width), border: s.borderWidth + ' ' + s.borderStyle, bg: s.backgroundColor };
    });
    return {
      visible: !!pull && !document.getElementById('homeScreen').classList.contains('hidden'),
      title: pull?.querySelector('strong')?.textContent,
      sub: pull?.querySelector('small')?.textContent,
      cards
    };
  });
  console.log('HOME PULL:', JSON.stringify(info, null, 2));
  const pull = await page.$('#homeScreen .hm-pull');
  if (pull) await pull.screenshot({ path: out + '/home-pull-after.png' });
  await page.screenshot({ path: out + '/home-after.png', fullPage: true });
  console.log('ERRORS:', JSON.stringify(errs));
  await browser.close();
})();

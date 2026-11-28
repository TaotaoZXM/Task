const { chromium } = require('/Users/xiaoming/.workbuddy/binaries/node/versions/22.22.2-6/lib/node_modules/@playwright/cli/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 930 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });
  const base = 'http://127.0.0.1:8896/task/demo';
  await page.goto(base, { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('goto:', e.message));
  await page.waitForTimeout(2500);
  const out = '/Users/xiaoming/Projects/Task/.playwright-cli';

  await page.screenshot({ path: out + '/v1-taskpull.png', fullPage: true });
  const nav = await page.evaluate(() => ({
    dock: [...document.querySelectorAll('.task-dock-item')].map(e => e.textContent.trim()),
    h1: document.querySelector('.screen:not(.hidden) h1')?.textContent
  }));
  console.log('DEFAULT VIEW:', JSON.stringify(nav));

  await page.evaluate(() => window.showScreen && window.showScreen('manage'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: out + '/v2-mytasks.png', fullPage: true });
  const manage = await page.evaluate(() => ({
    h1: document.querySelector('#wsManage h1')?.textContent,
    voiceBtn: !!document.querySelector('#wsVoiceEntry'),
    voiceRect: (() => { const r = document.querySelector('#wsVoiceEntry')?.getBoundingClientRect(); return r && { w: Math.round(r.width), h: Math.round(r.height) }; })(),
    addBtn: !!document.querySelector('#wsManageAdd')
  }));
  console.log('MY TASKS:', JSON.stringify(manage));

  // 点语音入口 -> 应进入 start 屏
  await page.click('#wsVoiceEntry');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: out + '/v3-voice-from-mytasks.png', fullPage: true });
  const afterVoice = await page.evaluate(() => ({
    startVisible: !document.getElementById('startScreen')?.classList.contains('hidden'),
    activeDock: document.querySelector('.task-dock-item.active')?.textContent.trim()
  }));
  console.log('VOICE ENTRY RESULT:', JSON.stringify(afterVoice));

  // 回 Task Pull，点 + 号
  await page.evaluate(() => window.showScreen && window.showScreen('overview'));
  await page.waitForTimeout(800);
  await page.click('.dr-add');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: out + '/v4-voice-from-plus.png', fullPage: true });
  const afterPlus = await page.evaluate(() => ({
    startVisible: !document.getElementById('startScreen')?.classList.contains('hidden'),
    activeDock: document.querySelector('.task-dock-item.active')?.textContent.trim()
  }));
  console.log('PLUS ENTRY RESULT:', JSON.stringify(afterPlus));

  await page.evaluate(() => window.showScreen && window.showScreen('today'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: out + '/v5-daily.png', fullPage: true });
  const today = await page.evaluate(() => document.querySelector('.screen:not(.hidden) h1')?.textContent);
  console.log('DAILY H1:', today);
  console.log('ERRORS:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  console.log('OK');
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });

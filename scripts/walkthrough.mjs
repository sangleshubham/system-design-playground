/**
 * Run after npm run build with Playwright available via NODE_PATH. The process
 * binds only to localhost and always uses SQLite in memory. Set REVIEW_LIVE=1
 * and provide DEEPSEEK_API_KEY explicitly to include the two billable checks.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { once } from 'node:events';
const { chromium } = createRequire(import.meta.url)('playwright');
const output = resolve(process.env.WALKTHROUGH_DIR || 'walkthrough');
await mkdir(output, { recursive: true });
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'production';
const live = process.env.REVIEW_LIVE === '1';
if (!live) delete process.env.DEEPSEEK_API_KEY;
const { createApp } = await import('../backend/dist/app.js');
const server = createApp().listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const errors = [];
const record = process.env.RECORD === '1';
async function walkthrough(phone) {
  const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const ctx = await browser.newContext({
    viewport,
    hasTouch: phone,
    ...(record ? { recordVideo: { dir: output, size: viewport } } : {}),
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180));
  });
  page.setDefaultTimeout(6500);
  await page.addInitScript(() =>
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent =
        '.key-display,.workspace-stub,input[aria-label="Access key"],.workspace-menu h3{color:transparent!important;background:#bbb!important}';
      document.head.appendChild(style);
    }),
  );
  const wait = (ms) => page.waitForTimeout(ms);
  const snap = async (title) => {
    await wait(record ? 650 : 300);
    await page.screenshot({ path: output + '/' + (phone ? 'mobile-' : '') + title + '.png' });
    const overflow = await page.evaluate(
      () => document.querySelector('main').scrollWidth - innerWidth,
    );
    assert(overflow <= 1, title + ' overflows by ' + overflow + 'px');
  };
  const click = async (loc) => {
    if (phone) await loc.tap();
    else await loc.click();
    await wait(record ? 330 : 95);
  };
  const text = (s) => page.getByText(s, { exact: true }).first();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const add = async (name) => {
    if (phone) await click(button('Add'));
    await click(page.locator('.pal-card[aria-label="Add ' + name + '"]'));
  };
  const wire = async (from, to) => {
    await click(button('Output from ' + from));
    await click(button('Input to ' + to));
  };
  try {
    await page.goto(base);
    await text('Start learning').waitFor();
    await snap('welcome');
    await click(button('Stop server B'));
    await text('120 req/s').waitFor();
    await snap('failover');
    await click(button('Restore B'));
    await click(button('Start learning'));
    await click(button('Create a new key'));
    const key = await page.locator('.key-display').innerText();
    assert.equal(key.length, 14);
    await click(button('I saved my key'));
    await text('Start challenge').waitFor();
    await snap('home');
    await click(text('Lab'));
    await page.locator('.act .level-card').first().waitFor();
    assert.equal(await page.locator('.level-card').count(), 57);
    await snap('lab');
    if (!phone) {
      await click(page.locator('.diff-chip').first());
      assert((await page.locator('.level-card').count()) < 57);
      await click(page.locator('.diff-chip').first());
      await page.getByLabel('Search challenges').fill('Pastebin');
      await wait(120);
      assert.equal(await page.locator('.level-card').count(), 1);
      await click(text('Pastebin'));
      await snap('empty');
      for (const name of ['Client', 'Load Balancer', 'Rate Limiter']) await add(name);
      await wire('Client', 'Load Balancer');
      await wire('Load Balancer', 'Rate Limiter');
      await snap('pastebin');
      await click(button('Check design'));
      await text('Design check').waitFor();
      await snap('check');
      const result = await page.locator('dialog[open]').innerText();
      assert(result.includes('17') && result.includes('Load Balancer → Web Server'), result);
      if (live) {
        const start = Date.now();
        await button('AI review').last().click();
        const panel = page.locator('app-ai-review-panel');
        await panel.locator('h2').waitFor();
        console.log('First local hint', Date.now() - start);
        const heading = await panel.locator('h2').innerText();
        assert(heading.includes('Add two Web Server nodes.'));

        await panel.locator('article').waitFor({ timeout: 50000 });
        console.log('Flash', Date.now() - start, await panel.innerText());
        assert.equal(await panel.locator('h2').innerText(), heading);
        await snap('flash');
        await click(button('Deep review'));
        await text('Test your design').waitFor({ timeout: 50000 });
        console.log('Deep', await panel.innerText());
        assert.equal(await panel.locator('h2').innerText(), heading);
        await snap('deep');
        await click(button('Back to canvas'));
        await click(button('AI review'));
        await panel.getByText('Saved', { exact: true }).waitFor();
      }
      await click(button('Back to canvas'));
      await click(page.locator('nav >> text=Lab'));
      await click(page.locator('.act').getByText('The Static App', { exact: true }));
    } else {
      await click(page.locator('.act').getByText('The Static App', { exact: true }));
      await click(button('Guide'));
      await snap('guide');
      await click(button('Guide'));
    }
    await click(page.locator('.start button'));
    await add('CDN');
    await add('Web Server');
    await wire('Client', 'CDN');
    await wire('CDN', 'Web Server');
    await add('Blob Storage');
    await wire('Web Server', 'Blob Storage');
    await click(button('Tidy'));
    await wait(500);
    await snap('canvas');
    await click(button('Trace flow'));
    await click(button('Next hop'));
    await snap('trace');
    await click(button('Next hop'));
    await click(button('Next hop'));
    await click(button('End trace'));
    await click(button('Check design'));
    await text('Level complete').waitFor();
    await snap('passed');
    await click(page.getByRole('button', { name: /Next level/ }));
    await text('The 3-Tier Web App').waitFor();
    await click(page.locator('nav >> text=Home'));
    await text('1/57 completed').waitFor();
    await click(page.locator('nav >> text=Sandbox'));
    await snap('sandbox');
    await click(page.locator('.example').first());
    await page.locator('.node-host').first().waitFor();
    assert.equal(await page.locator('.node-host').count(), 6);
    await wait(450);
    await snap('pattern');
    await click(button('Switch to dark theme'));
    await snap('dark');
    await page.reload();
    await page.locator('.node-host').first().waitFor();
    await click(page.locator('summary').first());
    await click(button('Switch key'));
    await click(text('I have a key'));
    await page.locator('input[aria-label="Access key"]').fill(key);
    await click(text('Continue'));
    await text('1/57 completed').waitFor();
    await click(page.locator('nav >> text=Lab'));
    await click(page.locator('.act').getByText('The Static App', { exact: true }));
    await page.locator('.node-host').first().waitFor();
    assert.equal(await page.locator('f-connection').count(), 3);
    await snap('restore');
  } catch (e) {
    await page.screenshot({ path: output + '/failure.png' });
    throw e;
  } finally {
    await ctx.close();
    if (record)
      await rename(
        await page.video().path(),
        output + '/' + (phone ? 'mobile' : 'desktop') + '.webm',
      );
  }
}
try {
  await walkthrough(false);
  await walkthrough(true);
  assert.deepEqual(errors, []);
  console.log('Walkthrough passed');
} finally {
  await browser.close();
  server.close();
}

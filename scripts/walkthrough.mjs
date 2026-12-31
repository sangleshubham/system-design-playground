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
    if (!phone) {
      await click(button('Full screen'));
      await button('Exit full screen').waitFor();
    }
    await click(button('Test outage'));
    await click(button('Stop CDN'));
    await text('Route blocked').waitFor();
    await text('1 offline · 2 cut off').waitFor();
    await click(button('Close outage test'));
    await click(button('Load test'));
    const load = page.getByRole('dialog', { name: 'Load test' });
    const readings = () => load.locator('.metrics strong').allTextContents();
    await load.getByRole('slider', { name: 'Cache hit rate' }).press('End');
    await load.getByText('15 ms', { exact: true }).waitFor();
    await snap('load-cache');
    await page.keyboard.press('Escape');
    await load.waitFor({ state: 'hidden' });
    if (!phone) await click(button('Exit full screen'));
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
    await click(button('Load test'));
    assert.deepEqual(await readings(), ['500', '0', '50 ms', '$1.60']);
    await click(button('Traffic spike'));
    assert.deepEqual(await readings(), ['1,000', '500', '50 ms', '$1.60']);
    await snap('load-spike');
    await click(phone ? button('Try 2 instances') : button('Add instance of SQL Database'));
    assert.deepEqual(await readings(), ['1,500', '0', '50 ms', '$2.10']);
    await snap('load-scaled');
    await click(button('Reset changes'));
    assert.deepEqual(await readings(), ['1,000', '500', '50 ms', '$1.60']);
    await click(button('Close load test'));
    assert.equal(await page.locator('.node-host').count(), 6);
    await click(button('Test outage'));
    const route = page.getByRole('list', { name: 'Current route' });
    await text('Route available').waitFor();
    assert((await route.innerText()).includes('Server A'));
    await click(button('Stop Server A'));
    await text('Rerouted').waitFor();
    assert((await route.innerText()).includes('Server B'));
    await snap('rerouted');
    await click(button('Stop Server B'));
    await text('Route blocked').waitFor();
    await text('2 offline · 1 cut off').waitFor();
    await snap('outage');
    await click(button('Restore all'));
    await text('Route available').waitFor();
    await page.getByRole('combobox', { name: 'From' }).selectOption({ label: 'SQL Database' });
    await text('No initial route').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('app-outage-dialog').waitFor({ state: 'detached' });
    await click(button('Switch to dark theme'));
    await snap('dark');
    await click(button('Load test'));
    await click(button('Traffic spike'));
    await snap('load-dark');
    await click(button('Close load test'));
    await click(button('Test outage'));
    await text('Route available').waitFor();
    await click(button('Stop Load Balancer'));
    await text('1 offline · 3 cut off').waitFor();
    await snap('outage-dark');
    await click(button('Close outage test'));
    const server = page.locator('.node-host .name').filter({ hasText: 'Server A' });
    const replica = page.getByRole('button', { name: /^Add replica/ });
    if (phone) {
      await click(server);
      await click(replica);
    } else {
      await server.click({ button: 'right' });
      await click(page.getByRole('menuitem', { name: /^Add replica/ }));
    }
    await wait(500);
    await snap('replica-dark');
    await click(button('Test outage'));
    await click(button('Stop Server A'));
    await click(button('Stop Server B'));
    await text('Rerouted').waitFor();
    assert((await route.innerText()).includes('Server A (2)'));
    await click(button('Close outage test'));
    await page.keyboard.press('Control+s');
    await text('Saved ✓').waitFor();
    await page.reload();
    await text('Server A (2)').waitFor();
    assert.equal(await page.locator('f-connection').count(), 7);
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
    await click(button('Switch to light theme'));
    await click(page.locator('nav >> text=Lab'));
    await click(page.locator('.act').getByText('The 3-Tier Web App', { exact: true }));
    await click(page.locator('.start button'));
    for (const name of ['Load Balancer', 'Web Server', 'SQL Database']) await add(name);
    await wire('Client', 'Load Balancer');
    await wire('Load Balancer', 'Web Server');
    await wire('Web Server', 'SQL Database');
    await click(button('Tidy'));
    await wait(500);
    await click(page.locator('.node-host .name').filter({ hasText: 'Web Server' }));
    await replica.waitFor();
    assert((await replica.innerText()).includes('2 links · +$0.40/hr'));
    await button('Test outage').click({ trial: true });
    await page
      .locator('.node-host .name')
      .filter({ hasText: 'SQL Database' })
      .click({ trial: true });
    await snap('replica-preview');
    await click(replica);
    await wait(500);
    await snap('replica');
    await click(button('Undo'));
    assert.equal(await page.locator('f-connection').count(), 3);
    await click(button('Redo'));
    assert.equal(await page.locator('f-connection').count(), 5);
    await click(button('Test outage'));
    await click(button('Stop Web Server'));
    await text('Rerouted').waitFor();
    assert((await route.innerText()).includes('Web Server (2)'));
    await click(button('Close outage test'));
    await click(button('Check design'));
    await text('Level complete').waitFor();
    await snap('replica-passed');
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

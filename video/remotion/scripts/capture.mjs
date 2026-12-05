#!/usr/bin/env node
// Capture real web/demo.html textures for the RecallRouter demo film.
// Adapted from hack-whitecircle-halo/video-remotion/capture_labelguard.py and the
// video-shotcraft capture template. Serves ../../web on 127.0.0.1:<ephemeral>,
// drives the REAL UI (no init scripts, no shims) and fails on any page error.
//
// Outputs:
//   public/textures/full_*.png   full-page 2x textures (1440 CSS px wide)
//   public/textures/*.png        element crops at 4x (hero evidence)
//   src/layout.json              element boxes in CSS px (page coordinates)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REPO = path.resolve(ROOT, '..', '..');
const WEB = path.join(REPO, 'web');
const TEX = path.join(ROOT, 'public', 'textures');
const LAYOUT = path.join(ROOT, 'src', 'layout.json');
const VW = 1440;
const VH = 900;
const APPROVER = 'J. Doe, biomed eng. (demo)'; // fits the 28-char input without scrolling
const STRONG_DRAFT = 'Z-2699-2026'; // device class I (P1), udi_di_exact; the recall itself is Class II
const EXTRACT_RECORDS = ['Z-2698-2026', 'Z-1411-2025', 'Z-0135-2026', 'Z-0811-2026'];
const HOLDOUT_MISSES = ['Z-9005-2026', 'Z-9007-2026'];

fs.mkdirSync(TEX, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json' };
function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.resolve(WEB, '.' + (rel === '/' ? '/demo.html' : rel));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const holdout = JSON.parse(fs.readFileSync(path.join(REPO, 'eval', 'blind_holdout.json'), 'utf8'));
const holdoutById = Object.fromEntries(holdout.records.map((r) => [r.product_res_number, r]));

const layout = { viewport: { w: VW, h: VH }, pages: {}, crops: {} };
const errors = [];

async function box(page, locator) {
  const b = await locator.boundingBox();
  const sy = await page.evaluate(() => window.scrollY);
  const sx = await page.evaluate(() => window.scrollX);
  if (!b) throw new Error('no bounding box');
  return { x: +(b.x + sx).toFixed(1), y: +(b.y + sy).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
}

async function fullPage(page, name, boxes) {
  await page.mouse.move(2, 2);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(120);
  const pageH = await page.evaluate(() => document.documentElement.scrollHeight);
  const els = {};
  for (const [k, loc] of Object.entries(boxes)) els[k] = await box(page, loc);
  await page.screenshot({ path: path.join(TEX, `${name}.png`), fullPage: true });
  layout.pages[name] = { w: VW, h: pageH, scale: 2, elements: els };
  console.log(`[full] ${name}.png ${VW}x${pageH} css @2x`);
}

async function crop(page, name, locator, scale, subs = {}) {
  await locator.scrollIntoViewIfNeeded();
  await page.mouse.move(2, 2); // no hover states in the texture
  await page.waitForTimeout(80);
  const b = await locator.boundingBox();
  const rel = {};
  for (const [k, loc] of Object.entries(subs)) {
    const sb = await loc.boundingBox();
    if (sb) rel[k] = { x: +(sb.x - b.x).toFixed(1), y: +(sb.y - b.y).toFixed(1), w: +sb.width.toFixed(1), h: +sb.height.toFixed(1) };
  }
  await locator.screenshot({ path: path.join(TEX, `${name}.png`) });
  layout.crops[name] = { w: +b.width.toFixed(1), h: +b.height.toFixed(1), scale, sub: rel };
  console.log(`[crop] ${name}.png ${b.width.toFixed(0)}x${b.height.toFixed(0)} css @${scale}x`);
}

async function open(browser, url, dsf) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: dsf, colorScheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#queue li button');
  await page.waitForSelector('#audit li');
  return { ctx, page };
}


// Locate substrings inside a <textarea> (relative to a container element) with the
// standard mirror-div technique. Runs AFTER the crop is taken; the mirror is removed.
async function markTerms(page, cropName, containerSel, fieldSel, terms) {
  const res = await page.evaluate(({ containerSel, fieldSel, terms }) => {
    const ta = document.querySelector(fieldSel);
    const cont = document.querySelector(containerSel);
    const cs = getComputedStyle(ta);
    const m = document.createElement('div');
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'tabSize', 'wordSpacing']) m.style[p] = cs[p];
    m.style.borderStyle = 'solid';
    m.style.whiteSpace = 'pre-wrap';
    m.style.overflowWrap = 'break-word';
    m.style.position = 'absolute';
    m.style.visibility = 'hidden';
    m.style.width = ta.getBoundingClientRect().width + 'px';
    const tr = ta.getBoundingClientRect();
    m.style.left = (tr.left + window.scrollX) + 'px';
    m.style.top = (tr.top + window.scrollY) + 'px';
    m.textContent = ta.value;
    document.body.appendChild(m);
    const cr = cont.getBoundingClientRect();
    const out = {};
    for (const t of terms) {
      const i = ta.value.indexOf(t);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(m.firstChild, i);
      r.setEnd(m.firstChild, i + t.length);
      const rects = [...r.getClientRects()].map((b) => ({ x: +(b.left - cr.left).toFixed(1), y: +(b.top - cr.top).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }));
      out[t] = rects;
    }
    m.remove();
    return out;
  }, { containerSel, fieldSel, terms });
  layout.crops[cropName].marks = { ...(layout.crops[cropName].marks || {}), ...res };
}

const draftButton = (page, id) => page.locator('#queue li button', { hasText: id }).first();

async function selectStrongDraft(page) {
  const btn = draftButton(page, STRONG_DRAFT);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForFunction((id) => {
    const d = document.getElementById('detail');
    return d && d.textContent.includes(id);
  }, STRONG_DRAFT);
  // keep the selected row visible inside the scrolling queue list
  await draftButton(page, STRONG_DRAFT).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function main() {
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/demo.html`;
  const browser = await chromium.launch();
  try {
    for (const dsf of [2, 4]) {
      const full = dsf === 2;
      const sfx = full ? '' : '';
      // ---- (a)+(b) queue, strong draft, Rovo explain ----
      let { ctx, page } = await open(browser, url, dsf);
      if (full) {
        await fullPage(page, 'full_initial', {
          hero: page.locator('header .hero'),
          queue: page.locator('#queue'),
          detail: page.locator('#detail'),
          sec2: page.locator('section[aria-labelledby=h-custom]'),
          sec3: page.locator('section[aria-labelledby=h-audit]'),
        });
      } else {
        await crop(page, 'hero', page.locator('header .hero'), dsf);
        await crop(page, 'weak_detail', page.locator('#detail'), dsf);
      }
      await selectStrongDraft(page);
      if (full) {
        await fullPage(page, 'full_queue', {
          hero: page.locator('header .hero'),
          queue: page.locator('#queue'),
          row: draftButton(page, STRONG_DRAFT),
          detail: page.locator('#detail'),
          sec1: page.locator('section[aria-labelledby=h-queue]'),
        });
      } else {
        await crop(page, 'queue', page.locator('#queue'), dsf);
        await crop(page, 'sec1_top', page.locator('section[aria-labelledby=h-queue]'), dsf, { queue: page.locator('#queue'), row: draftButton(page, STRONG_DRAFT), detail: page.locator('#detail'), lozenges: page.locator('#detail p').first(), ids: page.locator('#detail > div').first() });
        await crop(page, 'detail', page.locator('#detail'), dsf);
      }
      await page.getByRole('button', { name: 'Explain with Rovo Action' }).click();
      const rovo = page.locator('#detail .msg.okay').first();
      await rovo.locator('ol li').first().waitFor({ state: 'visible' });
      const li = await rovo.locator('ol li').count();
      if (li < 1) throw new Error('Rovo checklist did not render');
      if (full) {
        await fullPage(page, 'full_rovo', { detail: page.locator('#detail'), rovo, sec1: page.locator('section[aria-labelledby=h-queue]') });
      } else {
        await crop(page, 'rovo', rovo, dsf);
        await crop(page, 'detail_rovo', page.locator('#detail'), dsf, { rovo, ol: rovo.locator('ol'), explain: page.getByRole('button', { name: 'Explain with Rovo Action' }) });
      }
      layout.rovoChecklistItems = li;
      await ctx.close();

      // ---- (c) safety blocks, fresh reload ----
      ({ ctx, page } = await open(browser, url, dsf));
      const sec3 = page.locator('section[aria-labelledby=h-audit]');
      if (!full) await crop(page, 'sec3_b0', sec3, dsf, { b1: page.locator('#safety'), b2: page.locator('#safety2'), audit: page.locator('#audit') });
      await page.click('#safety');
      await page.locator('#safety-out .msg.blocked').waitFor();
      await page.waitForFunction(() => document.querySelector('#audit').textContent.includes('approver_required'));
      if (!full) {
        await crop(page, 'blocked1', page.locator('#safety-out .msg.blocked'), dsf);
        await crop(page, 'sec3_b1', sec3, dsf, { msg: page.locator('#safety-out .msg.blocked'), audit: page.locator('#audit'), b1: page.locator('#safety'), b2: page.locator('#safety2') });
      }
      await page.click('#safety2');
      await page.waitForFunction(() => document.querySelector('#safety-out').textContent.includes('manual_identity_verification_required'));
      await page.waitForFunction(() => document.querySelector('#audit').textContent.includes('manual_identity_verification_required'));
      if (full) {
        await fullPage(page, 'full_safety', { sec3, out: page.locator('#safety-out'), audit: page.locator('#audit'), buttons: page.locator('#safety') });
      } else {
        await crop(page, 'blocked2', page.locator('#safety-out .msg.blocked'), dsf);
        await crop(page, 'sec3_b2', sec3, dsf, { msg: page.locator('#safety-out .msg.blocked'), audit: page.locator('#audit'), b1: page.locator('#safety'), b2: page.locator('#safety2') });
        await crop(page, 'audit_b2', page.locator('#audit'), dsf);
      }
      layout.safetyText = {
        audit: await page.locator('#audit').innerText(),
        last: await page.locator('#safety-out').innerText(),
      };
      await ctx.close();

      // ---- (d) extraction on real records + blind-holdout misses ----
      ({ ctx, page } = await open(browser, url, dsf));
      const sec2 = page.locator('section[aria-labelledby=h-custom]');
      layout.extract = layout.extract || {};
      for (const id of EXTRACT_RECORDS) {
        await page.selectOption('#ex', id);
        await page.click('#run');
        await page.locator('#custom-out h3').first().waitFor();
        if (full) {
          if (id === EXTRACT_RECORDS[0]) await fullPage(page, 'full_extract', { sec2, ci: page.locator('#ci'), out: page.locator('#custom-out') });
        } else {
          await crop(page, `ci_${id}`, page.locator('#ci'), dsf);
          await crop(page, `out_${id}`, page.locator('#custom-out'), dsf);
          await crop(page, `sec2_${id}`, sec2, dsf, { ci: page.locator('#ci'), pd: page.locator('#pd'), out: page.locator('#custom-out'), ids: page.locator('#custom-out h3').first(), udi: page.locator('#custom-out > div').nth(0), model: page.locator('#custom-out > div').nth(1), catalog: page.locator('#custom-out > div').nth(2), lot: page.locator('#custom-out > div').nth(3), run: page.locator('#run') });
        }
        if (!full) await markTerms(page, `sec2_${id}`, 'section[aria-labelledby=h-custom]', '#ci', ['UDI-DI/GTIN:', 'UID/DI', '+B962CRX1200', 'UDI-DI: None;', 'UDI:']);
        layout.extract[id] = { ci: await page.locator('#ci').inputValue(), out: await page.locator('#custom-out').innerText() };
      }
      for (const id of HOLDOUT_MISSES) {
        const r = holdoutById[id];
        await page.selectOption('#ex', '');
        await page.fill('#ci', r.code_info);
        await page.fill('#pd', r.product_description);
        await page.fill('#firm', r.recalling_firm);
        await page.fill('#pc', r.product_code);
        await page.selectOption('#cls', String(r.openfda.device_class[0]));
        await page.fill('#asset-id', '');
        await page.click('#run');
        await page.locator('#custom-out h3').first().waitFor();
        if (!full) {
          await crop(page, `ci_${id}`, page.locator('#ci'), dsf);
          await crop(page, `pd_${id}`, page.locator('#pd'), dsf);
          await crop(page, `out_${id}`, page.locator('#custom-out'), dsf);
          await crop(page, `sec2_${id}`, sec2, dsf, { ci: page.locator('#ci'), pd: page.locator('#pd'), out: page.locator('#custom-out'), ids: page.locator('#custom-out h3').first(), udi: page.locator('#custom-out > div').nth(0), model: page.locator('#custom-out > div').nth(1), catalog: page.locator('#custom-out > div').nth(2), lot: page.locator('#custom-out > div').nth(3), run: page.locator('#run') });
        }
        if (!full) {
          await markTerms(page, `sec2_${id}`, 'section[aria-labelledby=h-custom]', '#ci', ['Device Identifier (DI):', '00845678901234']);
          await markTerms(page, `sec2_${id}`, 'section[aria-labelledby=h-custom]', '#pd', ['Cat. No.', 'Cat. No. BPM-405']);
        }
        layout.extract[id] = { ci: await page.locator('#ci').inputValue(), pd: await page.locator('#pd').inputValue(), out: await page.locator('#custom-out').innerText() };
      }
      await ctx.close();

      // ---- (e) named approval -> Jira REST v3 ADF payload, fresh reload ----
      ({ ctx, page } = await open(browser, url, dsf));
      await selectStrongDraft(page);
      await page.fill('#approver', APPROVER);
      await page.locator('#approver').blur(); // no browser focus ring in the texture
      if (!full) await crop(page, 'approve_typed', page.locator('#detail'), dsf, { approver: page.locator('#approver'), approve: page.getByRole('button', { name: 'Approve & Create Jira Draft Ticket' }) });
      await page.getByRole('button', { name: 'Approve & Create Jira Draft Ticket' }).click();
      const jira = page.locator('#detail .msg.okay', { hasText: 'POST /rest/api/3/issue' }).first();
      await jira.waitFor();
      await page.waitForFunction(() => document.querySelector('#audit').textContent.includes('J. Doe'));
      if (full) {
        await fullPage(page, 'full_jira', { detail: page.locator('#detail'), jira, audit: page.locator('#audit') });
      } else {
        await crop(page, 'jira_top', jira, dsf);
        // scroll the <pre> to the ADF document body (description) like a reader would
        await jira.locator('pre').evaluate((pre) => {
          const i = pre.textContent.indexOf('"description"');
          const lines = pre.textContent.slice(0, Math.max(0, i)).split('\n').length;
          const lh = parseFloat(getComputedStyle(pre).lineHeight) || 18;
          pre.scrollTop = Math.max(0, (lines - 2) * lh);
        });
        await crop(page, 'jira_adf', jira.locator('pre'), dsf);
        await crop(page, 'audit_jira', page.locator('#audit'), dsf);
      }
      layout.jira = { text: (await jira.innerText()).slice(0, 6000), audit: await page.locator('#audit').innerText() };
      await ctx.close();
      void sfx;
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) {
    console.error('PAGE ERRORS:\n' + errors.join('\n'));
    process.exit(1);
  }
  fs.writeFileSync(LAYOUT, JSON.stringify(layout, null, 2) + '\n');
  console.log(`[layout] ${path.relative(ROOT, LAYOUT)} pageErrors=0`);
}

main().catch((e) => { console.error(e); process.exit(1); });

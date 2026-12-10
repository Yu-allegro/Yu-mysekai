const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const rootDir = path.resolve(__dirname, '..');

async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

(async () => {
  const srv = spawn(process.execPath, [path.join(rootDir, 'serve-public.js')], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let browser;
  try {
    await waitForServer('http://127.0.0.1:9090');

    browser = await puppeteer.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('http://127.0.0.1:9090', { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-site="5"]');

    // 0. Verify Windows-friendly font family (no thin MiSans) & Onboarding wizard
    const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    assert.ok(
      bodyFont.includes('Microsoft YaHei UI') && !bodyFont.includes('MiSans'),
      `Expected Microsoft YaHei UI font without MiSans, got: ${bodyFont}`,
    );
    await page.click('#openOnboardingBtn');
    await page.waitForSelector('[role="dialog"][aria-label="新手引导"]');
    await page.click('#onboardingNextBtn');
    await page.screenshot({ path: path.join(rootDir, 'analysis', 'verify-v2-onboarding.png') });
    await page.click('#onboardingNextBtn');
    await page.waitForSelector('#onboardingFinishBtn');
    await page.click('#onboardingFinishBtn');
    console.log('PASS typography & 3-step onboarding wizard');

    // 1. Verify all 4 harvest maps load with real backgrounds & calibration toggle
    for (const siteId of [5, 6, 7, 8]) {
      await page.click(`[data-site="${siteId}"]`);
      await page.waitForFunction(
        (id) => {
          const img = document.querySelector(`#world img[src*="bg/${id}.png"]`);
          return img && img.complete && img.naturalWidth > 0;
        },
        {},
        siteId,
      );
      const nodeCount = await page.$$eval('#world .map-node.fixture', (els) => els.length);
      assert.ok(nodeCount > 0, `Site ${siteId} should render fixture nodes`);
      console.log(`PASS map site ${siteId}: fixtures=${nodeCount}`);
    }

    // Check calibration toggle on site 8
    await page.click('#calibToggle');
    const calibCount = await page.$$eval('.calib-marker', (els) => els.length);
    assert.equal(calibCount, 3, 'Site 8 should show 3 calibration markers');
    await page.click('#calibToggle');

    // Back to site 5: verify material search, highlight, and inspector dialog
    await page.click('[data-site="5"]');
    await page.waitForSelector('#matList button');
    const firstMatText = await page.$eval('#matList button', (el) => el.innerText.split('\n')[0]);
    await page.click('#matList button');
    await page.waitForSelector('#hi');
    const highText = await page.$eval('#hi', (el) => el.textContent);
    assert.match(highText, /高亮 1 项/);

    // Click a highlighted node to open inspector dialog
    await page.click('.map-node.high');
    await page.waitForSelector('.tip');
    const tipText = await page.$eval('.tip', (el) => el.innerText);
    assert.ok(tipText.length > 5, 'Inspector tip should show content');
    await page.click('.tip-close');
    await page.click('#clearHighlights');

    // Screenshot desktop map view
    await page.screenshot({ path: path.join(rootDir, 'analysis', 'verify-v2-desktop.png') });

    // 2. Verify Theme Picker & Light/Dark toggle mutate CSS custom properties
    const primaryBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim(),
    );
    await page.click('#themeSeedBtn');
    await page.waitForSelector('[role="dialog"][aria-label="主题色与外观设置"]');
    await page.click('button:has-text("宵崎奏")').catch(async () => {
      // Puppeteer doesn't support :has-text; select by text evaluation
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find((x) => x.textContent?.includes('宵崎奏'));
        b?.click();
      });
    });
    await page.click('button[aria-label="关闭主题设置"]');
    const primaryAfter = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim(),
    );
    assert.notEqual(primaryBefore, primaryAfter, 'Theme seed switch should change --md-primary');

    await page.click('#themeModeBtn');
    const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    assert.equal(themeAttr, 'dark', 'Theme toggle should switch to dark');
    await page.click('#themeModeBtn');

    // 3. Verify Talks View: KPIs, placement recommender, character progress, pagination
    await page.click('[data-nav="talks"]');
    await page.waitForSelector('[data-talktab="recommend"]');
    const kpiText = await page.$eval('main', (el) => el.innerText);
    assert.match(kpiText, /对话组已读进度/);
    assert.match(kpiText, /已解锁未读对话组/);
    assert.match(kpiText, /待摆放的成品家具/);

    // Check pagination load-more works
    const beforeLoadMore = await page.$$eval('main .rounded-3xl', (els) => els.length);
    const loadMoreBtn = await page.$('#talksLoadMoreBtn');
    if (loadMoreBtn) {
      await loadMoreBtn.click();
      const afterLoadMore = await page.$$eval('main .rounded-3xl', (els) => els.length);
      assert.ok(afterLoadMore > beforeLoadMore, 'Pagination should load more recommendation cards');
    }

    // Check visitor optimal furniture planner tab
    await page.click('[data-talktab="visitor"]');
    await page.waitForSelector('[data-visitor-char="1"]');
    await page.click('[data-visitor-char="1"]');
    await page.click('[data-visitor-char="2"]');
    await page.click('[data-visitor-char="27"]');
    const visitorText = await page.$eval('main', (el) => el.innerText);
    assert.match(visitorText, /推荐新摆家具/);
    assert.match(visitorText, /本次可新增触发/);
    await page.click('#clearVisitorCharsBtn');

    // Switch to Character Overview (6 unit sections + 5-world Miku breakdown inside 6th section)
    await page.click('[data-talktab="characters"]');
    const unitCount = await page.$$eval('main section', (els) => els.length);
    assert.equal(unitCount, 6, 'Character overview should render 6 unit sections');
    const mikuOverviewCount = await page.$$eval('[data-miku-overview]', (els) => els.length);
    assert.equal(mikuOverviewCount, 5, 'Miku overview should render 5 Sekai worlds');
    await page.click('[data-miku-overview="31"]');
    await page.waitForSelector('[data-miku-world="31"]');
    const mikuFilterText = await page.$eval('main', (el) => el.innerText);
    assert.match(mikuFilterText, /初音未来（无人世界）/);
    console.log('PASS Talks view (recommender, pagination, 6-unit character overview, 5-world Miku)');

    // 4. Verify Fixtures View: 4-tier statuses, craftable workbench & 5-gate upgrade checker
    await page.click('[data-nav="fixtures"]');
    await page.waitForSelector('[data-fixstatus="placed"]');
    await page.click('[data-fixstatus="placed"]');
    const placedBadge = await page.$eval('main', (el) => el.innerText);
    assert.match(placedBadge, /已摆放/);
    await page.click('[data-fixstatus="crafted"]');

    await page.click('[data-fixtab="craftable"]');
    const craftableText = await page.$eval('main', (el) => el.innerText);
    assert.match(craftableText, /材料齐全可做清单/);

    await page.click('[data-fixtab="gates"]');
    await page.waitForSelector('[data-gate-card="1"]');
    const gateCardCount = await page.$$eval('[data-gate-card]', (els) => els.length);
    assert.equal(gateCardCount, 5, 'Gates tab should render 5 gate cards');
    console.log('PASS Fixtures view (4-tier status filters, craftable tab, 5 gate cards)');

    // 5. Verify Sync & Update View
    await page.click('[data-nav="sync"]');
    const syncText = await page.$eval('main', (el) => el.innerText);
    assert.match(syncText, /服务器一键同步/);
    assert.match(syncText, /应用内自更新/);

    // Verify synced master.json (75 materials, 55 fixtures), versions.json badge, and all 75 material icons in v2
    const assetAudit = await page.evaluate(async () => {
      const m = await (await fetch('/static/master/master.json')).json();
      const v = await (await fetch('/static/master/versions.json')).json();
      const iconNames = [
        ...new Set((m.mysekaiMaterials || []).map((x) => x.iconAssetbundleName).filter(Boolean)),
      ];
      const results = await Promise.all(
        iconNames.map(
          (name) =>
            new Promise((resolve) => {
              const img = new Image();
              img.onload = () => resolve({ name, ok: img.naturalWidth > 0 });
              img.onerror = () => resolve({ name, ok: false });
              img.src = `/static/icons/material/${name}.png`;
            }),
        ),
      );
      return {
        materials: m.mysekaiMaterials?.length,
        fixtures: m.mysekaiSiteHarvestFixtures?.length,
        dataVersion: v?.data_version,
        totalIcons: iconNames.length,
        loadedIcons: results.filter((r) => r.ok).length,
      };
    });
    assert.equal(assetAudit.materials, 75, 'v2 master.json should have 75 materials');
    assert.equal(assetAudit.fixtures, 55, 'v2 master.json should have 55 harvest fixtures');
    assert.equal(assetAudit.loadedIcons, assetAudit.totalIcons, 'All v2 material icons should load');
    if (assetAudit.dataVersion) {
      assert.ok(
        syncText.includes(assetAudit.dataVersion),
        `SyncView should show master version ${assetAudit.dataVersion}`,
      );
    }
    console.log(
      `PASS Sync & Update view + v2 assets (materials=${assetAudit.materials}, fixtures=${assetAudit.fixtures}, icons=${assetAudit.loadedIcons}/${assetAudit.totalIcons}, master=${assetAudit.dataVersion})`,
    );

    // 6. Verify Mobile Layout (390x844) with simulated Android edge-to-edge safe-area insets
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--safe-top-fallback', '44px');
      document.documentElement.style.setProperty('--safe-bottom-fallback', '24px');
    });
    await page.click('[data-nav-mobile="map"]');
    await page.waitForSelector('[data-nav-mobile="map"]');
    // Close drawer if open from desktop viewport so mobile map renders unobstructed, then test toggle
    const hasAside = await page.$('aside[aria-label="材料筛选与站点统计"]');
    if (hasAside) await page.click('#drawerToggleBtn');
    await new Promise((r) => setTimeout(r, 150));

    const mobileLayoutCheck = await page.evaluate(() => {
      const headerCapsule = document.querySelector('header > div');
      const nav = document.querySelector('nav[aria-label="移动端底部导航"]');
      const zoom = document.querySelector('[data-map-zoom="true"]');
      if (!headerCapsule || !nav || !zoom) {
        return { ok: false, reason: 'Missing mobile header/nav/zoom element' };
      }
      const hRect = headerCapsule.getBoundingClientRect();
      const nRect = nav.getBoundingClientRect();
      const zRect = zoom.getBoundingClientRect();
      return {
        ok: hRect.top >= 44 && nRect.bottom <= 844 - 24 && zRect.bottom <= nRect.top - 8,
        hTop: hRect.top,
        nTop: nRect.top,
        nBottom: nRect.bottom,
        zBottom: zRect.bottom,
      };
    });
    assert.ok(mobileLayoutCheck.ok, `Mobile safe-area/zoom check failed: ${JSON.stringify(mobileLayoutCheck)}`);
    await page.screenshot({ path: path.join(rootDir, 'analysis', 'verify-v2-mobile.png') });

    // Verify mobile filter drawer clears bottom nav
    await page.click('#drawerToggleBtn');
    await page.waitForSelector('aside[aria-label="材料筛选与站点统计"]');
    const drawerCheck = await page.evaluate(() => {
      const aside = document.querySelector('aside[aria-label="材料筛选与站点统计"]');
      const nav = document.querySelector('nav[aria-label="移动端底部导航"]');
      if (!aside || !nav) return { ok: false };
      const aRect = aside.getBoundingClientRect();
      const nRect = nav.getBoundingClientRect();
      return { ok: aRect.bottom <= nRect.top - 4, aBottom: aRect.bottom, nTop: nRect.top };
    });
    assert.ok(drawerCheck.ok, `Mobile filter drawer overlapped bottom nav: ${JSON.stringify(drawerCheck)}`);
    await page.click('#drawerToggleBtn');

    // Verify mobile inspector dialog (.tip) clears bottom nav
    await page.click('.map-node.fixture');
    await page.waitForSelector('.tip');
    const tipCheck = await page.evaluate(() => {
      const tip = document.querySelector('.tip');
      const nav = document.querySelector('nav[aria-label="移动端底部导航"]');
      if (!tip || !nav) return { ok: false };
      const tRect = tip.getBoundingClientRect();
      const nRect = nav.getBoundingClientRect();
      return { ok: tRect.bottom <= nRect.top - 8, tBottom: tRect.bottom, nTop: nRect.top };
    });
    assert.ok(tipCheck.ok, `Mobile inspector tip overlapped bottom nav: ${JSON.stringify(tipCheck)}`);
    await page.click('.tip-close');

    // Verify ThemePicker modal clears top safe area
    await page.click('#themeSeedBtn');
    await page.waitForSelector('[role="dialog"][aria-label="主题色与外观设置"]');
    const modalCheck = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"][aria-label="主题色与外观设置"]');
      if (!dlg) return { ok: false };
      const dRect = dlg.getBoundingClientRect();
      return { ok: dRect.top >= 44, dTop: dRect.top };
    });
    assert.ok(modalCheck.ok, `Mobile ThemePicker overlapped status bar: ${JSON.stringify(modalCheck)}`);
    await page.click('button[aria-label="关闭主题设置"]');

    console.log('PASS Mobile responsive viewport, safe-area insets & zero-overlap checks');

    assert.deepEqual(pageErrors, [], `Unexpected pageerrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
    console.log('ALL V2 E2E CHECKS PASSED WITH 0 ERRORS');
  } finally {
    if (browser) await browser.close();
    srv.kill('SIGTERM');
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

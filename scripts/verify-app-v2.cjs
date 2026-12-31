const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const server = require('../serve-public.js');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const verifyGatePlan = require('./verify-gate-plan.cjs');

const rootDir = path.resolve(__dirname, '..');

// No local save or credentials are required. Use one known point on each real map.
const state = { updatedResources: {
  userMysekaiBlueprints: [{ mysekaiBlueprintId: 226 }],
  userMysekaiMaterials: [10, 21, 22].map(mysekaiMaterialId => ({ mysekaiMaterialId, quantity: 2 })),
  userMysekaiHarvestMaps: [5, 6, 7, 8].map(mysekaiSiteId => ({
    mysekaiSiteId,
    userMysekaiSiteHarvestFixtures: [{ mysekaiSiteHarvestFixtureId: 111, positionX: 0, positionZ: 0 }],
    userMysekaiSiteHarvestResourceDrops: [{ resourceId: 1, positionX: 0, positionZ: 0, quantity: 3 }],
  })),
} };

(async () => {
  fs.mkdirSync(path.join(rootDir, 'analysis'), { recursive: true });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await puppeteer.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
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

    const jpRequests = [];
    const backgrounds = new Set();
    const feed = { cached: state, response: null };
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const url = req.url();
      if (/\/(master-jp|catalog-jp\.min)\.json$/.test(url)) jpRequests.push(url);
      if (url === `${origin}/data/mysekai-state.json`) {
        return req.respond({ contentType: 'application/json', body: JSON.stringify(feed.cached) });
      }
      if (url === `${origin}/mysekai-state.json`) {
        if (feed.hold) return;
        return req.respond({ contentType: 'application/json', body: feed.response });
      }
      if (url.startsWith(`${origin}/static/bg/`)) backgrounds.add(path.basename(url));
      return req.continue();
    });
    await page.goto(origin, { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-site="5"]');
    assert.deepEqual(jpRequests, [], 'CN startup must not load JP data');
    assert.deepEqual([...backgrounds], ['5.png'], 'Only the displayed background should load on startup');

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
          return img && !img.hidden && img.complete && img.naturalWidth > 0;
        },
        {},
        siteId,
      );
      const nodeCount = await page.$$eval('#world .map-node.fixture', (els) => els.length);
      assert.ok(nodeCount > 0, `Site ${siteId} should render fixture nodes`);
      console.log(`PASS map site ${siteId}: fixtures=${nodeCount}`);
    }

    assert.equal(backgrounds.size, 4);
    // Check calibration toggle on site 8
    await page.click('#calibToggle');
    const calibCount = await page.$$eval('.calib-marker', (els) => els.length);
    assert.equal(calibCount, 3, 'Site 8 should show 3 calibration markers');
    await page.click('#calibToggle');

    // Back to site 5: verify material search, highlight, and inspector dialog
    await page.click('[data-site="5"]');
    await page.waitForSelector('#matList button');
    await page.waitForSelector('#world img[src*="bg/5.png"]:not([hidden])');
    await page.click('#matList button');
    await page.waitForSelector('#hi');
    const highText = await page.$eval('#hi', (el) => el.textContent);
    assert.match(highText, /高亮 1 项/);

    // Click a highlighted node to open inspector dialog
    assert.equal(await page.$$eval('.map-node.high', els => els.length), 1, 'One control per highlighted fixture');
    await page.click('.map-node.high');
    await page.waitForSelector('.tip');
    await page.waitForSelector('.map-node.fixture.high[aria-pressed="true"]');
    const tipText = await page.$eval('.tip', (el) => el.innerText);
    assert.match(tipText, /×3/, 'Inspector should report the simulated quantity');
    await page.click('.tip-close');
    await page.waitForSelector('.map-node.fixture.high[aria-pressed="false"]');
    await page.click('#clearHighlights');

    // Screenshot desktop map view
    await page.screenshot({ path: path.join(rootDir, 'analysis', 'verify-v2-desktop.png') });

    // 2. Verify Theme Picker & Light/Dark toggle mutate CSS custom properties
    const primaryBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim(),
    );
    await page.click('#themeSeedBtn');
    await page.waitForSelector('[role="dialog"][aria-label="主题色与外观设置"]');
    await page.evaluate(() => {
      const buttons = document.querySelectorAll('[role="dialog"] button');
      const seed = [...buttons].find((button) => button.textContent.includes('宵崎奏'));
      if (!seed) throw new Error('Theme seed unavailable');
      seed.click();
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
    await page.click('#talksLoadMoreBtn');
    const afterLoadMore = await page.$$eval('main .rounded-3xl', (els) => els.length);
    assert.ok(afterLoadMore > beforeLoadMore, 'Pagination should load more recommendation cards');

    // Both the full list and visitor planner must populate when first opened
    await page.click('[data-talktab="all"]');
    assert.match(await page.$eval('main', (el) => el.innerText), /共 [1-9]\d* 组/);
    await page.click('[data-talktab="visitor"]');
    await page.waitForSelector('[data-visitor-char="1"]');
    await page.click('[data-visitor-char="1"]');
    await page.click('[data-visitor-char="2"]');
    await page.click('[data-visitor-char="27"]');
    await page.click('#visitorPickerOptions > button');
    assert.equal(await page.$eval('#visitorPickerOptions', el => el.hidden), true);
    assert.match(await page.$eval('#visitorPickerToggle', el => el.innerText), /已选 3 位/);
    await page.click('#visitorPickerToggle');
    assert.equal(await page.$$eval('[data-visitor-char][aria-pressed="true"]', els => els.length), 3);
    await page.click('#visitorPickerToggle');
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
    const search = 'main input[type="search"]';
    await page.type(search, 'no-match-99999');
    assert.match(await page.$eval('main', (el) => el.innerText), /共 0 件/);
    await page.$eval(search, (el) => el.select());
    await page.keyboard.press('Backspace');
    assert.equal(await page.$eval(search, (el) => el.value), '');
    assert.match(await page.$eval('main', (el) => el.innerText), /共 [1-9]\d* 件/);
    await page.click('[data-fixstatus="placed"]');
    const placedBadge = await page.$eval('main', (el) => el.innerText);
    assert.match(placedBadge, /已摆放/);
    await page.click('[data-fixstatus="crafted"]');

    await page.click('[data-fixtab="craftable"]');
    const craftableText = await page.$eval('main', (el) => el.innerText);
    assert.match(craftableText, /材料齐全可做清单/);
    assert.match(craftableText, /大象玩偶/, 'Catalog status filter must not hide a craftable doll');

    await page.click('[data-fixtab="gates"]');
    await page.waitForSelector('[data-gate-card="1"]');
    const gateCardCount = await page.$$eval('[data-gate-card]', (els) => els.length);
    assert.equal(gateCardCount, 5, 'Gates tab should render 5 gate cards');
    console.log('PASS Fixtures view (4-tier status filters, craftable tab, 5 gate cards)');

    // 5. Verify Sync & Update View
    await page.click('[data-nav="sync"]');
    await page.waitForFunction(() => (document.querySelector('main')?.innerText || '').includes('服务器一键同步'));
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

    // Boot with simulated quick sync and a distinct JP save. Never send credentials.
    await page.evaluate((save) => {
      localStorage.setItem('mysekai_app_config_v1', JSON.stringify({
        serverUrl: location.origin, username: 'simulation', password: crypto.randomUUID(),
        harukiUid: '111111111', jpHarukiUid: '222222222',
      }));
      // Isolate manual selection from automatic gate recommendations.
      localStorage.setItem('mysekai_gate_auto_jp_v1', 'off');
      save.updatedResources.userMysekaiGates = [1, 2, 3, 4, 5, 6].map(mysekaiGateId =>
        ({ mysekaiGateId, mysekaiGateLevel: 1 }));
      save.updatedResources.userMysekaiHarvestMaps[0].userMysekaiSiteHarvestResourceDrops.push(
        { resourceId: 2, positionX: 0, positionZ: 0, quantity: 8 },
        { resourceType: 'material', resourceId: 201, positionX: 0, positionZ: 0, quantity: 1 },
      );
      localStorage.setItem('mysekai_cached_state_jp_v1', JSON.stringify(save));
    }, state);
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('#matList button');
    await page.click('#matList button');
    const cnMaterials = await page.$eval('#matList', el => el.innerText);
    assert.deepEqual(jpRequests, []);
    const [jpMaster, jpCatalog] = await Promise.all([
      ...['master-jp.json', 'catalog-jp.min.json'].map(file =>
        page.waitForResponse(r => r.url().endsWith('/static/master/' + file) && r.ok())),
      page.click('[data-region="jp"]'),
    ]);
    assert.equal((await jpCatalog.json()).lang, 'jp');
    const { mysekaiMaterials } = await jpMaster.json();
    assert.ok(mysekaiMaterials.length > 75);
    await page.evaluate(async materials => {
      await Promise.all(materials.map(async material => {
        const img = new Image();
        img.src = '/static/icons/material/' + material.iconAssetbundleName + '.png';
        await img.decode();
        if (!img.naturalWidth) throw Error(img.src);
      }));
    }, mysekaiMaterials);
    await page.waitForSelector('[data-region="jp"][aria-pressed="true"]:enabled');
    await page.waitForSelector('#matList button');
    const jpMaterials = await page.$eval('#matList', el => el.innerText);
    assert.match(jpMaterials, /硬质木材/);
    assert.doesNotMatch(jpMaterials, /苍蓝旋律水滴/);
    assert.equal(await page.$('#matList [aria-pressed="true"]'), null);
    async function query(selector, term) {
      await page.$eval(selector, el => el.select());
      await page.keyboard.press('Backspace');
      await page.keyboard.sendCharacter(term);
    }
    for (const term of ['心愿木材', '想いの木材']) {
      await query('#materialSearch', term);
      const rows = await page.$$eval('#matList button', els => els.map(el => el.innerText));
      assert.equal(rows.length, 1);
      assert.match(rows[0], /心愿木材/);
    }
    await page.click('[data-nav="fixtures"]');
    await page.waitForSelector(search);
    await query(search, 'no-match-99999');
    assert.match(await page.$eval('main', el => el.innerText), /共 0 件/);
    for (const term of ['璀璨流星', 'きらめく']) {
      await query(search, term);
      assert.match(await page.$eval('main', el => el.innerText), /璀璨流星/);
    }
    await page.click('[data-fixtab="gates"]');
    await page.waitForSelector('[data-gate-card]');
    const gates = await page.$$eval('[data-gate-card]', els =>
      els.map(el => [el.dataset.gateCard, el.innerText.includes('Lv.1 → Lv.2')]));
    assert.deepEqual(gates, ['1', '2', '3', '4', '5'].map(id => [id, true]));
    await page.click('[data-nav="talks"]');
    await page.waitForSelector('[data-talktab="visitor"]');
    await page.click('[data-talktab="visitor"]');
    await page.click('[data-visitor-char="1"]');
    await page.click('[data-nav="sync"]');
    const uid = 'input[aria-label*="游戏 ID"]';
    await page.waitForSelector(uid);
    assert.equal(await page.$eval(uid, el => el.value), '222222222');
    await page.click('[data-region="cn"]');
    await page.waitForSelector('[data-region="cn"][aria-pressed="true"]');
    assert.equal(await page.$eval(uid, el => el.value), '111111111');
    assert.match(await page.$eval('main', el => el.innerText), /国服资料版本/);
    await page.click('[data-nav="talks"]');
    await page.click('[data-talktab="visitor"]');
    assert.equal(await page.$eval('[data-visitor-char="1"]', el => el.ariaPressed), 'false');
    await page.click('[data-nav="map"]');
    await page.waitForSelector('#matList button[aria-pressed="true"]');
    assert.equal(await page.$eval('#matList', el => el.innerText), cnMaterials);
    await page.click('#clearHighlights');
    console.log('PASS JP lazy loading, icons, bilingual search, gates and region isolation');

    async function checkHeader(safeTop) {
      const layout = await page.evaluate((top) => {
        const header = document.querySelector('header');
        const controls = [header.firstElementChild, ...header.querySelectorAll('button')];
        const boxes = controls.map(el => el.getBoundingClientRect());
        return controls.length === 7 && document.documentElement.scrollWidth <= innerWidth &&
          boxes.every((box, i) => box.top >= top && box.right <= innerWidth &&
            box.left >= (i ? boxes[i - 1].right : 0) &&
            (!i || innerWidth >= 640 || (box.width >= 44 && box.height >= 44)));
      }, safeTop);
      assert.ok(layout, 'Header overlap, overflow or undersized target at ' + page.viewport().width);
    }
    for (const [width, height] of [[1280, 900], [1024, 768], [960, 720]]) {
      await page.setViewport({ width, height });
      await checkHeader(0);
      await page.click('#themeModeBtn');
      await checkHeader(0);
      await page.click('#themeModeBtn');
    }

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
    await page.waitForSelector('#world img[src*="bg/5.png"]:not([hidden])');

    await checkHeader(44);
    await page.click('#themeModeBtn');
    await checkHeader(44);
    await page.click('#themeModeBtn');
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

    await verifyGatePlan(page, origin, feed);

    assert.deepEqual(pageErrors, [], `Unexpected pageerrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
    console.log('ALL V2 E2E CHECKS PASSED WITH 0 ERRORS');
  } finally {
    server.close();
    if (browser) await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

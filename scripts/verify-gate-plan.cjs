const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function site(mysekaiSiteId, rows) {
  return {
    mysekaiSiteId,
    userMysekaiSiteHarvestFixtures: rows.map(([positionX, positionZ, mysekaiSiteHarvestFixtureId]) => ({
      positionX, positionZ, mysekaiSiteHarvestFixtureId, userMysekaiSiteHarvestFixtureStatus: 'spawned',
    })),
    userMysekaiSiteHarvestResourceDrops: rows.flatMap(([positionX, positionZ, , ...items]) =>
      items.map(([resourceId, quantity]) => ({ positionX, positionZ, resourceType: 'mysekai_material', resourceId, quantity }))),
  };
}

function save(level, materials, clearing) {
  return {
    updatedResources: {
      now: Date.UTC(2026, 0, 1, level),
      userMysekaiGates: [1, 2, 3, 4, 5].map(mysekaiGateId => ({ mysekaiGateId, mysekaiGateLevel: level })),
      userMysekaiMaterials: materials,
      userMysekaiHarvestMaps: [
        site(5, clearing),
        site(6, [[0, 0, 2001, [6, 9]], [7, -9, 1001, [1, 4]], [-8, 6, 2001, [12, 1]]]),
        site(7, [[0, 0, 2001, [6, 9]], [-8, 7, 1001, [1, 4]], [6, -6, 4001, [20, 1]]]),
        site(8, [[-12, 0, 2001, [6, 9]], [-18, 7, 2001, [9, 1]], [-7, -7, 2001, [12, 1]]]),
      ],
    },
  };
}

const first = save(1, [], [
  [0, 0, 1001, [1, 5]], [7, 8, 1001, [1, 3]],
  [-5, 6, 2001, [6, 2], [12, 1], [6, 2]], [-7, -5, 1001, [2, 1]],
]);
const second = save(3, [{ mysekaiMaterialId: 1, quantity: 9999 }], [
  [0, 0, 1001, [1, 5]], [5, 10, 1001, [2, 7]], [8, -5, 4001, [20, 1]], [-7, 9, 4001, [22, 3]],
]);
const firstPicks = [1, 12, 6];
const secondPicks = [2, 20, 22];
const firstPins = ['0,0', '7,8', '-5,6'];
const secondPins = ['5,10', '8,-5', '-7,9'];
const drawer = 'aside[aria-label="材料筛选与站点统计"]';
const high = '.map-node.high';

module.exports = async function verifyGatePlan(page, origin, feed) {
  const out = process.env.GATE_SHOTS || path.resolve(__dirname, '../analysis');
  fs.mkdirSync(out, { recursive: true });
  async function shot(name) {
    // The glass lens moves on animation frames outside the Web Animations API.
    await page.waitForFunction(() => !document.querySelector('.map-top-bar [data-glass-moving]'));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(document.getAnimations()
        .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map(animation => animation.finished.catch(() => {})));
    });
    const errors = await page.evaluate(() => {
      const errors = [];
      const nav = document.querySelector('nav[aria-label="移动端底部导航"]');
      const bottom = nav?.clientHeight ? nav.getBoundingClientRect().top - 4 : innerHeight;
      for (const el of document.querySelectorAll('html, .map-top-bar, .map-filter-drawer, #gateSuggestions, #gatePlan, .tip, [data-plan-material]')) {
        const box = el.getBoundingClientRect();
        if (el.scrollWidth > el.clientWidth + 1 || box.left < -1 || box.right > innerWidth + 1) {
          errors.push(`Horizontal overflow in ${el.id || el.className || el.tagName}`);
        }
        if (el.matches('.map-filter-drawer, .tip, .map-top-bar') && box.bottom > bottom) {
          errors.push(`Navigation overlaps ${el.className}`);
        }
      }
      const topBar = document.querySelector('.map-top-bar');
      const filterDrawer = document.querySelector('.map-filter-drawer');
      if (topBar && filterDrawer) {
        const tb = topBar.getBoundingClientRect();
        const fd = filterDrawer.getBoundingClientRect();
        const overlapsX = tb.left < fd.right - 1 && tb.right > fd.left + 1;
        const overlapsY = tb.top < fd.bottom - 1 && tb.bottom > fd.top + 1;
        if (overlapsX && overlapsY) {
          errors.push(`Top bar overlaps filter drawer (tb.bottom=${tb.bottom.toFixed(1)}, fd.top=${fd.top.toFixed(1)})`);
        }
      }
      const plan = document.querySelector('#gatePlan');
      if (plan && plan.getBoundingClientRect().top < document.querySelector('header').getBoundingClientRect().bottom) {
        errors.push('Plan heading obscured by header');
      }
      if (document.querySelector('vite-error-overlay')) errors.push('Vite error overlay');
      return errors;
    });
    await page.screenshot({ path: path.join(out, `gate-${name}.png`) });
    assert.deepEqual(errors, [], name);
  }
  async function sync(data) {
    // Bad JSON exercises the failed request path without an expected browser HTTP error.
    feed.response = data ? JSON.stringify(data) : '{';
    const ready = 'header button[aria-label="一键同步"]:enabled';
    await Promise.all([page.waitForResponse(`${origin}/mysekai-state.json`), page.click(ready)]);
    await page.waitForSelector(ready);
  }
  async function pins(expected) {
    const positions = await page.$$eval(high, nodes => nodes.map(node => node.dataset.position));
    assert.deepEqual(positions.sort(), [...expected].sort(), 'Exactly one highlighted node per matching coordinate');
  }
  async function check(picks, expectedPins) {
    await page.waitForSelector('#world img[src*="bg/"]:not([hidden])');
    await page.waitForSelector('#gateAuto[aria-checked="true"]');
    const ids = await page.$$eval('#gateSuggestions [data-recommendation]', rows => rows.map(row => Number(row.dataset.recommendation)));
    assert.deepEqual(ids, picks);
    assert.match(await page.$eval('#hi', el => el.innerText), /智能高亮\s*3\s*项/);
    await pins(expectedPins);
  }
  async function inspect(name) {
    await page.click(`${high}[data-position="-5,6"]`);
    await page.waitForSelector('.tip');
    const text = await page.$eval('.tip', el => el.innerText);
    assert.match(text, /心愿石块\s*×4/);
    assert.match(text, /钻石\s*×1/);
    await shot(name);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.tip', { hidden: true });
  }
  async function plan(name) {
    await page.click('#openGatePlan');
    await page.waitForSelector('#gatePlan [data-plan-material="1"]', { visible: true });
    assert.equal(await page.$$eval('[data-plan-material]', els => els.length), 50);
    assert.equal(await page.$$eval('[data-gate-card]', els => els.length), 5);
    const wood = await page.$eval('[data-plan-material="1"]', el => el.innerText);
    assert.match(wood, /心愿木材/);
    assert.match(wood, /初始空地/);
    assert.match(wood, /心愿沙滩/);
    assert.match(wood, /烂漫花田/);
    await shot(name);
    if (name.includes('mobile')) return;
    await page.click('[data-fixtab="catalog"]');
    await page.click('[data-fixtab="gates"]');
    assert.equal(await page.$eval('#gatePlan button', el => el.getAttribute('aria-expanded')), 'false');
  }

  feed.cached = first;
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluate(() => {
    localStorage.removeItem('mysekai_theme_prefs_v1');
    localStorage.removeItem('mysekai_cached_state_v1');
    localStorage.setItem('mysekai_app_config_v1', JSON.stringify({
      serverUrl: location.origin, username: 'simulation', password: crypto.randomUUID(),
    }));
  });
  await page.reload({ waitUntil: 'networkidle0' });
  for (const [id, picks, positions] of [
    [5, firstPicks, firstPins],
    [6, [6, 12, 1], ['0,0', '7,-9', '-8,6']],
    [7, [6, 20, 1], ['0,0', '-8,7', '6,-6']],
    [8, [6, 12, 9], ['-12,0', '-18,7', '-7,-7']],
  ]) {
    await page.click(`[data-site="${id}"]`);
    await page.waitForFunction(site => document.querySelector(`#world img[src*="bg/${site}.png"]:not([hidden])`)?.naturalWidth > 0, {}, id);
    await check(picks, positions);
    await shot(`desktop-light-map-${id}`);
  }
  await page.click('[data-site="5"]');
  await page.waitForSelector('#world img[src*="bg/5.png"]:not([hidden])');
  await inspect('desktop-light-point');
  const camera = () => page.$eval('#world', el => el.style.transform);
  const initial = await camera();
  await page.click('button[aria-label="放大地图"]');
  const zoomed = await camera();
  assert.notEqual(zoomed, initial);
  const dragStart = await page.evaluate(() => {
    const view = document.querySelector('#view').getBoundingClientRect();
    const candidates = [
      [view.left + 160, view.top + 240],
      [view.left + 220, view.top + 320],
      [view.left + 320, view.top + 260],
      [view.left + 260, view.top + 420],
    ];
    for (const [x, y] of candidates) {
      const el = document.elementFromPoint(x, y);
      if (el && !el.closest('.map-node')) return { x, y };
    }
    return { x: view.left + 180, y: view.top + 260 };
  });
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragStart.x + 22, dragStart.y + 16, { steps: 3 });
  await page.mouse.up();
  assert.notEqual(await camera(), zoomed);
  await page.click('button[aria-label="重置视野"]');
  assert.equal(await camera(), initial);
  await plan('desktop-light-plan');
  await page.click('[data-nav="map"]');
  await page.waitForSelector('#materialSearch');
  await page.type('#materialSearch', '硬质木材');
  assert.equal(await page.$$eval('#matList button', els => els.length), 1);
  await page.click('#matList button');
  await pins([...firstPins, '-7,-5']);
  await page.$eval('#materialSearch', el => el.select());
  await page.keyboard.press('Backspace');
  assert.equal(await page.$$eval('#matList button', els => els.length), 4);
  await page.click('#clearHighlights');
  await pins([]);
  // Per-site manual isolation: Site 6 keeps its own smart picks while Site 5 stays cleared.
  await page.click('[data-site="6"]');
  await check([6, 12, 1], ['0,0', '7,-9', '-8,6']);
  await page.click('[data-site="5"]');
  await page.waitForSelector('#restoreGateAuto');
  await pins([]);
  await sync(null);
  await pins([]);
  await page.click('#restoreGateAuto');
  await check(firstPicks, firstPins);
  await page.click('#clearHighlights');
  await sync(first);
  await check(firstPicks, firstPins);
  await sync(second);
  await check(secondPicks, secondPins);
  assert.ok(await page.$('.map-node.fixture:not(.high)[data-position="0,0"]'), 'Stocked wood still exists but loses its highlight');
  await shot('desktop-light-after-sync');
  await sync(second);
  await check(secondPicks, secondPins);
  await page.click('#openGatePlan');
  await page.waitForSelector('[data-gate-card="1"]');
  assert.match(await page.$eval('[data-gate-card="1"]', el => el.innerText), /Lv\.3 → Lv\.4/);
  await page.click('[data-nav="map"]');
  await page.waitForSelector('#gateSuggestions');
  await sync(null);
  await check(secondPicks, secondPins);
  await sync({ error: 'invalid snapshot' });
  await check(secondPicks, secondPins);
  for (const [data, label] of [
    [save(40, [], []), '满级'],
    [save(3, Array.from({ length: 75 }, (_, i) => ({ mysekaiMaterialId: i + 1, quantity: 1000000 })), []), '已备齐'],
    [save(1, [], []), '本图暂无'],
    [save(1, undefined, []), '材料库存'],
  ]) {
    await sync(data);
    await pins([]);
    assert.ok((await page.$eval('#gateSuggestions', el => el.innerText)).includes(label), label);
  }
  await sync(second);
  await check(secondPicks, secondPins);
  // Web reload must keep persisted localStorage state instead of reverting to static /data/mysekai-state.json.
  await page.reload({ waitUntil: 'networkidle0' });
  await check(secondPicks, secondPins);
  await page.click('#gateAuto');
  await page.waitForSelector('#gateAuto[aria-checked="false"]');
  await pins([]);
  await sync(first);
  await pins([]);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#gateAuto[aria-checked="false"]');
  await pins([]);
  await page.click('#gateAuto');
  await check(firstPicks, firstPins);

  // A delayed older response must not replace a later import or its persisted cache.
  feed.hold = true;
  const [staleRequest] = await Promise.all([
    page.waitForRequest(`${origin}/mysekai-state.json`),
    page.click('header button[aria-label="一键同步"]'),
  ]);
  await page.waitForSelector('header button[aria-label="正在同步"]');
  feed.hold = false;
  // Import invalid JSON payloads and verify existing state is retained.
  await page.click('[data-nav="sync"]');
  await page.waitForSelector('main input[type="file"]');
  for (const badPayload of [{}, 123]) {
    await page.$eval('main input[type="file"]', (el, data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify(data)], 'bad.json', { type: 'application/json' }));
      el.files = transfer.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, badPayload);
    await page.waitForFunction(() => document.querySelector('main').innerText.includes('不包含有效的烤森游戏数据'));
  }
  await page.click('[data-nav="map"]');
  await page.waitForSelector('#gateSuggestions');
  await check(firstPicks, firstPins);
  await page.click('[data-nav="sync"]');
  await page.waitForSelector('main input[type="file"]');
  // Import a partial inventory with the existing file input, retaining the cached map and levels.
  await page.$eval('main input[type="file"]', (el, data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([JSON.stringify(data)], 'sample.json', { type: 'application/json' }));
    el.files = transfer.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { userMysekaiMaterials: second.updatedResources.userMysekaiMaterials });
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('已导入 sample.json'));
  assert.equal(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('mysekai_cached_state_v1')).updatedResources.userMysekaiMaterials[0]?.quantity),
    9999, 'Import must persist before a pending sync returns');
  const received = page.waitForResponse(`${origin}/mysekai-state.json`);
  await staleRequest.respond({ contentType: 'application/json', body: JSON.stringify(second) });
  await (await received).buffer();
  await page.waitForFunction(() => {
    const data = JSON.parse(localStorage.getItem('mysekai_cached_state_v1'))?.updatedResources;
    return data?.userMysekaiMaterials[0]?.quantity === 9999 && data.userMysekaiGates[0].mysekaiGateLevel === 1;
  });
  await page.click('[data-nav="map"]');
  await page.waitForSelector('#gateSuggestions');
  await check([6, 12, 2], ['-5,6', '-7,-5']);
  assert.equal(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('mysekai_cached_state_v1')).updatedResources.userMysekaiGates[0].mysekaiGateLevel),
    1, 'Delayed response must not replace the imported cache');
  await sync(first);
  await check(firstPicks, firstPins);
  console.log('PASS gate plan: cache, 4 maps, shared point, manual search, recovery, repeat, failure, opt-out, reload and import');

  await page.setViewport({ width: 1280, height: 720 });
  await shot('desktop-compact');
  await page.setViewport({ width: 1080, height: 720 });
  await shot('desktop-narrow');
  await page.setViewport({ width: 960, height: 720 });
  await shot('desktop-half');
  await page.setViewport({ width: 1280, height: 900 });
  await page.click('#themeSeedBtn');
  await page.waitForSelector('[role="dialog"][aria-label="主题色与外观设置"]');
  await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find(el => el.textContent.includes('宵崎奏')).click());
  await page.click('button[aria-label="关闭主题设置"]');
  await page.click('#themeModeBtn');
  await page.waitForSelector('html[data-theme="dark"]');
  await shot('desktop-dark-map');
  await page.click('#drawerToggleBtn');
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top-fallback', '44px');
    document.documentElement.style.setProperty('--safe-bottom-fallback', '24px');
  });
  await page.waitForSelector('#hi', { visible: true });
  await shot('mobile-dark-map');
  await inspect('mobile-dark-point');
  await page.click('#drawerToggleBtn');
  await page.waitForSelector(drawer);
  await check(firstPicks, firstPins);
  await shot('mobile-dark-filter');
  await plan('mobile-dark-plan');
  await page.click('#themeModeBtn');
  await page.waitForSelector('html[data-theme="light"]');
  await shot('mobile-light-plan');
  await page.click('[data-nav-mobile="map"]');
  await page.waitForSelector('#drawerToggleBtn');
  await page.click('#drawerToggleBtn');
  await page.waitForSelector(drawer);
  await shot('mobile-light-filter');
  await page.setViewport({ width: 360, height: 740 });
  await shot('mobile-360-filter');
  console.log('PASS gate plan: desktop, compact, half, mobile, 360, theme, safe areas and screenshots', out);
};

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { mockCapGet } = vi.hoisted(() => ({
  mockCapGet: vi.fn(),
}));

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    CapacitorHttp: {
      ...actual.CapacitorHttp,
      get: mockCapGet,
    },
  };
});

import { Capacitor } from '@capacitor/core';
import {
  decodeConfigToken,
  encodeConfigToken,
  mergeImportedConfig,
  parseServerJsonObject,
} from './configImport';
import {
  DEFAULT_CONFIG,
  platformAPI,
  resolveResourceUrl,
} from './platform';
import { colorForMaterial, summarizeSite } from './mapData';
import {
  computeGateUpgradeSummary,
  computeProgressSnapshot,
  computeVisitorPlacementPlan,
  extractStateSets,
  type EnrichedTalkGroup,
  type FixtureOwnershipStatus,
  type ProgressSnapshot,
  type VisitorFixtureScope,
} from './progress';
import { formatBeijingTime, toBeijingIsoString } from './timeFormat';
import { uploadSuiteBytes } from './harukiUpload';
import { buildMd3Tokens, pickContrastInk } from '../theme/md3';
import { THEME_SEEDS } from '../theme/seeds';
import { Checkbox } from '../components/liquid-glass/controls/Checkbox';
import { computeSelectMenuPosition } from '../components/liquid-glass/glass-select';
import { resolveVisitorPickerUnitMap } from '../views/TalksView';
import type { CatalogData, MasterData, MySekaiState } from '../types/mysekai';

const require = createRequire(import.meta.url);
const desktopHaruki = require('../../electron/harukiUpload.cjs');

/** Deterministic PRNG (Mulberry32) for reproducible property-based fuzzing. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle<T>(rng: () => number, arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function hexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = hexRgb(hex).map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(hexA);
  const b = lum(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Independent naive greedy set-cover reference oracle for differential verification. */
function naiveVisitorPlacementOracle(
  progress: ProgressSnapshot,
  selectedUnitIds: number[],
  scope: VisitorFixtureScope,
  includeLocked: boolean,
) {
  const unitSet = new Set(selectedUnitIds);
  const requireUnlocked = !includeLocked && progress.hasTalkState;
  const ownershipPriority: Record<FixtureOwnershipStatus, number> = {
    placed: 3,
    crafted: 2,
    blueprint_only: 1,
    missing: 0,
  };
  const inScope = (status: FixtureOwnershipStatus) => {
    if (status === 'placed') return false;
    if (scope === 'crafted') return status === 'crafted';
    if (scope === 'craftable') return status === 'crafted' || status === 'blueprint_only';
    return true;
  };

  const alreadyCovered: EnrichedTalkGroup[] = [];
  const uncovered: EnrichedTalkGroup[] = [];
  for (const tg of progress.talkGroups) {
    if (tg.status === 'read' || tg.characters.length === 0 || tg.fixtures.length === 0) continue;
    if (requireUnlocked && tg.status !== 'unlocked_unread') continue;
    if (!tg.characters.every((c) => unitSet.has(c.characterUnitId))) continue;
    if (tg.fixtures.some((f) => f.status === 'placed')) {
      alreadyCovered.push(tg);
    } else {
      uncovered.push(tg);
    }
  }

  let remaining = [...uncovered];
  const chosenFixtureIds = new Set<number>();
  const steps: Array<{ fixtureId: number; talkIds: number[] }> = [];

  while (remaining.length > 0) {
    const byFixture = new Map<number, { status: FixtureOwnershipStatus; talks: EnrichedTalkGroup[] }>();
    for (const tg of remaining) {
      const seenFix = new Set<number>();
      for (const f of tg.fixtures) {
        if (!inScope(f.status) || chosenFixtureIds.has(f.id) || seenFix.has(f.id)) continue;
        seenFix.add(f.id);
        let entry = byFixture.get(f.id);
        if (!entry) byFixture.set(f.id, (entry = { status: f.status, talks: [] }));
        entry.talks.push(tg);
      }
    }
    if (byFixture.size === 0) break;

    let bestId = -1;
    let bestTalks: EnrichedTalkGroup[] = [];
    let bestScore: [number, number, number, number, number] | null = null;

    for (const [fid, { status, talks }] of byFixture.entries()) {
      const unlocked = talks.filter((t) => t.status === 'unlocked_unread').length;
      const priority = ownershipPriority[status];
      const multi = talks.filter((t) => t.characters.length >= 2).length;
      const chars = new Set<number>();
      for (const t of talks) for (const c of t.characters) chars.add(c.characterUnitId);
      const score: [number, number, number, number, number] = [
        talks.length,
        unlocked,
        priority,
        multi,
        chars.size,
      ];
      let better = !bestScore;
      if (bestScore) {
        for (let i = 0; i < score.length; i++) {
          if (score[i] !== bestScore[i]) {
            better = score[i] > bestScore[i];
            break;
          }
          if (i === score.length - 1) {
            better = fid < bestId;
          }
        }
      }
      if (better) {
        bestId = fid;
        bestTalks = talks;
        bestScore = score;
      }
    }

    if (bestId === -1) break;
    chosenFixtureIds.add(bestId);
    steps.push({ fixtureId: bestId, talkIds: bestTalks.map((t) => t.id) });
    const coveredIds = new Set(bestTalks.map((t) => t.id));
    remaining = remaining.filter((t) => !coveredIds.has(t.id));
  }

  return {
    alreadyCoveredIds: alreadyCovered.map((t) => t.id),
    steps,
    unmatchedIds: remaining.map((t) => t.id),
    craftableExtraCount: remaining.filter((t) => t.fixtures.some((f) => f.status === 'blueprint_only')).length,
  };
}

describe('INV-1: configImport & platform URL/origin security properties', () => {
  it('round-trips arbitrary whitespace-wrapped tokens including explicit harukiAutoUpload=false', () => {
    const rng = mulberry32(0x1001);
    const wsChars = [' ', '\n', '\r\n', '\t'];
    const passwords = ['abc', 'p@ss!#中文123', 'a:b:c', '  lead-space', ''];
    for (let i = 0; i < 60; i++) {
      const autoUpload = i % 2 === 0 ? false : true;
      const proto = i % 3 === 0 ? 'https' : 'http';
      const port = randInt(rng, 8000, 9999);
      const cfg = {
        serverUrl: `${proto}://192.0.2.${randInt(rng, 1, 250)}:${port}`,
        username: `user_${i}`,
        password: pick(rng, passwords),
        updateManifestUrl: i % 4 === 0 ? `https://cdn-${i}.example.test/manifest.json` : '',
        harukiUid: String(1000000000 + i),
        harukiAutoUpload: autoUpload,
        harukiUploadCode: `code-${i}-xyz`,
      };
      const token = encodeConfigToken(cfg);
      // Inject random chat-app line breaks and spaces inside the base64 body
      let wrapped = 'mysekai-cfg:';
      const body = token.slice('mysekai-cfg:'.length);
      for (let pos = 0; pos < body.length; pos += randInt(rng, 5, 19)) {
        wrapped += body.slice(pos, pos + 19);
        if (pos + 19 < body.length) wrapped += pick(rng, wsChars);
      }
      // Actually split cleanly without losing or duplicating chars:
      const chunks: string[] = [];
      for (let pos = 0; pos < body.length; ) {
        const step = randInt(rng, 4, 17);
        chunks.push(body.slice(pos, pos + step));
        pos += step;
      }
      wrapped = 'mysekai-cfg:' + chunks.join(pick(rng, wsChars));

      const decoded = decodeConfigToken(wrapped);
      expect(decoded.serverUrl).toBe(cfg.serverUrl);
      expect(decoded.username).toBe(cfg.username);
      expect(decoded.password).toBe(cfg.password);
      expect(decoded.harukiAutoUpload).toBe(autoUpload);

      // Merging over a config with harukiAutoUpload: true MUST flip it to false when token says false
      const merged = mergeImportedConfig(
        { ...DEFAULT_CONFIG, harukiAutoUpload: !autoUpload },
        decoded,
      );
      expect(merged.harukiAutoUpload).toBe(autoUpload);
    }
  });

  it('rejects non-http(s) URLs, embedded credentials, and CRLF in configImport & resolveResourceUrl', () => {
    const badUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'file:///etc/passwd',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/file',
      'http://user:pass@example.com:8000',
      'http://203.0.113.10:8000@attacker.tld',
      'https://example.com/path\r\nX-Injected: yes',
      'http://example.com/a\nb',
    ];
    for (const bad of badUrls) {
      expect(() =>
        parseServerJsonObject({ serverUrl: bad, username: 'u', password: 'p' }),
      ).toThrow();
      expect(() =>
        parseServerJsonObject({ assets_http: { base: bad, user: 'u', password: 'p' } }),
      ).toThrow();
      expect(() =>
        parseServerJsonObject({
          serverUrl: 'https://valid.example.test',
          username: 'u',
          updateManifestUrl: bad,
        }),
      ).toThrow();
      expect(() => resolveResourceUrl('https://valid.example.test/manifest.json', bad)).toThrow();
    }

    // Valid relative & absolute http(s) URLs still resolve cleanly
    expect(
      resolveResourceUrl('https://valid.example.test/app-updates/manifest.json', 'web-1.0.18.zip'),
    ).toBe('https://valid.example.test/app-updates/web-1.0.18.zip');
  });

  it('blocks HTTP Basic credential leakage on origin-prefix confusion URLs in checkUpdate', async () => {
    const origFetch = globalThis.fetch;
    const capturedAuths: Array<{ url: string; auth?: string }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedAuths.push({ url: String(input), auth: headers.Authorization });
      return new Response(
        JSON.stringify({ webVersion: '1.0.0', webBundleUrl: 'b.zip', webSha256: '0'.repeat(64) }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const attackUrls = [
        'https://mysekai.example.com.attacker.tld/manifest.json',
        'http://192.0.2.10:80001/manifest.json',
      ];
      for (const attackUrl of attackUrls) {
        capturedAuths.length = 0;
        await platformAPI.checkUpdate({
          ...DEFAULT_CONFIG,
          serverUrl: attackUrl.startsWith('https')
            ? 'https://mysekai.example.com'
            : 'http://192.0.2.10:8000',
          username: 'victim',
          password: 'secret-password',
          updateManifestUrl: attackUrl,
        });
        expect(capturedAuths).toHaveLength(1);
        expect(capturedAuths[0].auth).toBeUndefined();
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('forwards HTTP Basic Auth headers when Capacitor fetches /suite-meta.txt and /suite-latest.bin', async () => {
    const isNativeSpy = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    mockCapGet.mockReset();
    mockCapGet.mockImplementation(async (opts: { url: string; headers?: Record<string, string> }) => {
      if (opts.url.endsWith('/suite-meta.txt')) {
        return { status: 200, data: 'UID: 1000000000000000001\n', headers: {}, url: opts.url };
      }
      if (opts.url.endsWith('/suite-latest.bin')) {
        return { status: 404, data: '', headers: {}, url: opts.url };
      }
      return { status: 200, data: '{}', headers: {}, url: opts.url };
    });

    try {
      await platformAPI.uploadSuiteToHaruki({
        ...DEFAULT_CONFIG,
        serverUrl: 'http://192.0.2.10:8000',
        username: 'pjsk',
        password: 'secret',
        harukiUploadCode: 'valid-code',
        harukiUid: '1000000000000000001',
      });
      const metaCall = mockCapGet.mock.calls.find(([o]) => o.url.endsWith('/suite-meta.txt'))?.[0];
      const suiteCall = mockCapGet.mock.calls.find(([o]) => o.url.endsWith('/suite-latest.bin'))?.[0];
      expect(metaCall?.headers?.Authorization).toMatch(/^Basic /);
      expect(suiteCall?.headers?.Authorization).toMatch(/^Basic /);
    } finally {
      isNativeSpy.mockRestore();
      mockCapGet.mockReset();
    }
  });
});

describe('INV-2: mapData conservation, prototype safety, dedup & cache isolation properties', () => {
  it('is idempotent over duplicate selectedKeys, prototype-safe, quantity=0 aligned, and cache-isolated across 100 random maps', () => {
    const rng = mulberry32(0x2002);
    const protoKeys = ['toString', '__proto__', 'constructor', 'valueOf', 'hasOwnProperty'];

    // Direct prototype pollution safety checks
    for (const pk of protoKeys) {
      const col = colorForMaterial({ id: 999, name: 'x', mysekaiMaterialType: pk });
      expect(typeof col).toBe('string');
      expect(col).toMatch(/^#[0-9a-fA-F]{6}$/);
    }

    for (let trial = 0; trial < 100; trial++) {
      const matCount = randInt(rng, 2, 12);
      const mysekaiMaterials = Array.from({ length: matCount }, (_, i) => ({
        id: i + 1,
        name: `材料${i + 1}`,
        mysekaiMaterialType: i === 0 ? pick(rng, protoKeys) : pick(rng, ['wood', 'mineral', 'plant']),
      }));
      const mysekaiSiteHarvestFixtures = [
        { id: 1, mysekaiSiteHarvestFixtureType: 'wood' },
        { id: 2, mysekaiSiteHarvestFixtureType: pick(rng, protoKeys) },
      ];
      const master: MasterData = { mysekaiMaterials, mysekaiSiteHarvestFixtures };

      const dropCount = randInt(rng, 0, 25);
      const drops = Array.from({ length: dropCount }, () => {
        const isEventDrop = rng() < 0.15;
        return {
          resourceType: isEventDrop ? 'material' : 'mysekai_material',
          resourceId: isEventDrop ? 201 : randInt(rng, 1, matCount),
          positionX: randInt(rng, -5, 5),
          positionZ: randInt(rng, -5, 5),
          quantity: rng() < 0.25 ? 0 : randInt(rng, 1, 5),
        };
      });
      const fixtures = Array.from({ length: randInt(rng, 1, 8) }, () => ({
        mysekaiSiteHarvestFixtureId: rng() < 0.5 ? 1 : 2,
        positionX: randInt(rng, -5, 5),
        positionZ: randInt(rng, -5, 5),
      }));
      const state: MySekaiState = {
        updatedResources: {
          userMysekaiHarvestMaps: [
            {
              mysekaiSiteId: 5,
              userMysekaiSiteHarvestFixtures: fixtures,
              userMysekaiSiteHarvestResourceDrops: drops,
            },
          ],
        },
      };

      const selected = Array.from({ length: randInt(rng, 1, 5) }, () =>
        `mysekai_material:${randInt(rng, 1, matCount)}`,
      );
      const deduped = [...new Set(selected)];
      const doubled = [...selected, ...selected];

      const s1 = summarizeSite(master, state, 5, deduped);
      const s2 = summarizeSite(master, state, 5, doubled);

      // 1. Prototype safety: all typeCounts values must be finite positive numbers
      for (const val of Object.values(s1.typeCounts)) {
        expect(typeof val).toBe('number');
        expect(Number.isFinite(val)).toBe(true);
      }

      // 2. Idempotency under duplicate selectedKeys
      expect(s2.highDropsByPos).toEqual(s1.highDropsByPos);

      // 3. quantity=0 alignment: materialCounts only holds positive quantities matching presentMaterials
      expect(Object.keys(s1.materialCounts).length).toBe(s1.presentMaterials.length);
      expect(s1.uniqueResources).toBeGreaterThanOrEqual(s1.presentMaterials.length);
      for (const val of Object.values(s1.materialCounts)) {
        expect(val).toBeGreaterThan(0);
      }

      // 4. Cache isolation: mutating returned objects must NOT poison subsequent calls
      const snapshotMatCounts = { ...s1.materialCounts };
      const snapshotTypeCounts = { ...s1.typeCounts };
      const snapshotPresentLen = s1.presentMaterials.length;
      s1.materialCounts['mysekai_material:1'] = 999999;
      s1.typeCounts['wood'] = 999999;
      s1.presentMaterials.length = 0;
      s1.materialByKey.clear();

      const s3 = summarizeSite(master, state, 5, deduped);
      expect(s3.materialCounts).toEqual(snapshotMatCounts);
      expect(s3.typeCounts).toEqual(snapshotTypeCounts);
      expect(s3.presentMaterials).toHaveLength(snapshotPresentLen);
      expect(s3.materialByKey.size).toBeGreaterThan(0);
    }
  });

  it('survives malformed non-array harvest fixtures and drops', () => {
    const malformed = {
      updatedResources: {
        userMysekaiHarvestMaps: [
          {
            mysekaiSiteId: 5,
            userMysekaiSiteHarvestFixtures: { bad: true },
            userMysekaiSiteHarvestResourceDrops: 'not-an-array',
          },
        ],
      },
    } as unknown as MySekaiState;
    const summary = summarizeSite(null, malformed, 5, ['mysekai_material:1']);
    expect(summary.fixturesCount).toBe(0);
    expect(summary.dropsCount).toBe(0);
  });
});

describe('INV-3: progress, visitor planner & Virtual Singer soundness properties', () => {
  it('survives malformed non-array save fields in extractStateSets and computeProgressSnapshot', () => {
    const malformedState = {
      updatedResources: {
        userMysekaiBlueprints: { corrupt: 1 },
        userMysekaiFixtures: { corrupt: 2 },
        userMysekaiSiteHousingLayouts: 'invalid',
        userMysekaiCharacterTalks: 42,
        userMysekaiMaterials: { corrupt: 3 },
        userMysekaiGates: { corrupt: 4 },
        userMysekaiGateCharacters: 'invalid',
      },
    } as unknown as MySekaiState;

    expect(() => extractStateSets(malformedState)).not.toThrow();
    const sets = extractStateSets(malformedState);
    expect(sets.ownedBlueprints.size).toBe(0);
    expect(sets.craftedQtyByFixture.size).toBe(0);
    expect(sets.placedFixtures.size).toBe(0);
    expect(sets.talkReadMap.size).toBe(0);
    expect(sets.hasMaterialInventory).toBe(false);
  });

  it('does not expand base Miku ID 21 into all 5 Sekai Mikus when multiple Miku units exist', () => {
    const multiMikuCatalog: CatalogData = {
      characters: [
        {
          id: 21,
          name: '初音未来',
          unitVariants: [
            { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
            { id: 28, gameCharacterId: 21, unit: 'idol', colorCode: '#33ccbb' },
            { id: 31, gameCharacterId: 21, unit: 'school_refusal', colorCode: '#33ccbb' },
          ],
        },
      ],
      characterUnits: [
        { id: 21, gameCharacterId: 21, unit: 'piapro', colorCode: '#33ccbb' },
        { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
        { id: 28, gameCharacterId: 21, unit: 'idol', colorCode: '#33ccbb' },
        { id: 31, gameCharacterId: 21, unit: 'school_refusal', colorCode: '#33ccbb' },
      ],
      fixtures: [
        { id: 1, name: '教室钢琴', mysekaiSettableLayoutType: 'floor' },
        { id: 2, name: '舞台灯', mysekaiSettableLayoutType: 'floor' },
        { id: 3, name: '无人桌子', mysekaiSettableLayoutType: 'floor' },
      ],
      blueprints: [
        { id: 1, fixtureId: 1, fixtureName: '教室钢琴' },
        { id: 2, fixtureId: 2, fixtureName: '舞台灯' },
        { id: 3, fixtureId: 3, fixtureName: '无人桌子' },
      ],
      talkGroups: [
        { id: 1, fixtureIds: [1], talkIds: [101], characterUnitIds: [27] },
        { id: 2, fixtureIds: [2], talkIds: [102], characterUnitIds: [28] },
        { id: 3, fixtureIds: [3], talkIds: [103], characterUnitIds: [31] },
      ],
    };
    const snap = computeProgressSnapshot(multiMikuCatalog, null);
    const planWithBase21 = computeVisitorPlacementPlan(snap, [21], { scope: 'all', includeLocked: true });
    expect(planWithBase21.totalEligibleCount).toBe(0);

    const planWithUnit27 = computeVisitorPlacementPlan(snap, [27], { scope: 'all', includeLocked: true });
    expect(planWithUnit27.totalEligibleCount).toBe(1);
    expect(planWithUnit27.steps.map((s) => s.fixtureId)).toEqual([1]);
  });

  it('computes accurate totalTalkCount including read talks and aggregates duplicate gate/blueprint materials', () => {
    const catalog: CatalogData = {
      characters: [{ id: 1, name: '星乃一歌', unitVariants: [{ id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' }] }],
      characterUnits: [{ id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' }],
      fixtures: [{ id: 5, name: '测试桌', mysekaiSettableLayoutType: 'floor' }],
      blueprints: [{ id: 50, fixtureId: 5, fixtureName: '测试桌' }],
      talkGroups: [
        { id: 1, fixtureIds: [5], talkIds: [1], characterUnitIds: [1] },
        { id: 2, fixtureIds: [5], talkIds: [2], characterUnitIds: [1] },
        { id: 3, fixtureIds: [5], talkIds: [3], characterUnitIds: [1] },
        { id: 4, fixtureIds: [5], talkIds: [4], characterUnitIds: [1] },
        { id: 5, fixtureIds: [5], talkIds: [5], characterUnitIds: [1] },
        { id: 6, fixtureIds: [5], talkIds: [6], characterUnitIds: [1] },
      ],
    };
    const master: MasterData = {
      mysekaiMaterials: [{ id: 1, name: '木头' }],
      mysekaiBlueprintMysekaiMaterialCosts: [
        { id: 1, mysekaiBlueprintId: 50, mysekaiMaterialId: 1, seq: 1, quantity: 5 },
        { id: 2, mysekaiBlueprintId: 50, mysekaiMaterialId: 1, seq: 2, quantity: 5 },
      ],
      mysekaiGates: [{ id: 1, unit: 'light_sound', name: '教室大门' }],
      mysekaiGateLevels: [
        { id: 1, mysekaiGateId: 1, level: 1, mysekaiGateMaterialGroupId: 9001 },
      ],
      mysekaiGateMaterialGroups: [
        { id: 1, groupId: 9001, mysekaiMaterialId: 1, quantity: 5 },
        { id: 2, groupId: 9001, mysekaiMaterialId: 1, quantity: 5 },
      ],
    };
    const state: MySekaiState = {
      updatedResources: {
        userMysekaiBlueprints: [{ mysekaiBlueprintId: 50 }],
        userMysekaiMaterials: [{ mysekaiMaterialId: 1, quantity: 7 }],
        userMysekaiGates: [{ mysekaiGateId: 1, mysekaiGateLevel: 0 }],
        userMysekaiCharacterTalks: [
          [1, true],
          [2, true],
          [3, true],
          [4, true],
          [5, false],
          [6, false],
        ],
      },
    };

    const snap = computeProgressSnapshot(catalog, state, master);
    const bp = snap.blueprintFixtures[0];
    expect(bp.unreadTalkCount).toBe(2);
    expect(bp.totalTalkCount).toBe(6);
    expect(bp.canCraftWithMaterials).toBe(false);
    expect(bp.materials).toHaveLength(1);
    expect(bp.materials[0].required).toBe(10);
    expect(bp.materials[0].missing).toBe(3);

    const gateSummary = computeGateUpgradeSummary(master, state, { light_sound: 'Leo/need' });
    expect(gateSummary.gates[0].canUpgrade).toBe(false);
    expect(gateSummary.gates[0].consecutiveUpgradableLevels).toBe(0);
    expect(gateSummary.gates[0].materials).toHaveLength(1);
    expect(gateSummary.gates[0].materials[0].required).toBe(10);
    expect(gateSummary.gates[0].materials[0].missing).toBe(3);
  });

  it('matches naive greedy set-cover oracle and is permutation-invariant across 100 random talk graphs (including >60 units)', () => {
    const rng = mulberry32(0x3003);
    const scopes: VisitorFixtureScope[] = ['crafted', 'craftable', 'all'];

    for (let trial = 0; trial < 100; trial++) {
      // Include >60 units on every 10th trial to exercise slow-path overflow parity
      const unitCount = trial % 10 === 0 ? 66 : randInt(rng, 4, 14);
      const fixCount = randInt(rng, 4, 15);
      const talkCount = randInt(rng, 5, 35);

      const characters = Array.from({ length: unitCount }, (_, i) => ({
        id: i + 1,
        name: `角色${i + 1}`,
        unitVariants: [{ id: i + 100, gameCharacterId: i + 1, unit: 'light_sound', colorCode: '#33aaee' }],
      }));
      const characterUnits = characters.map((c) => c.unitVariants[0]);
      const fixtures = Array.from({ length: fixCount }, (_, i) => ({
        id: i + 1,
        name: `家具${i + 1}`,
        mysekaiSettableLayoutType: 'floor',
      }));
      const blueprints = fixtures.map((f) => ({
        id: f.id,
        fixtureId: f.id,
        fixtureName: f.name,
      }));
      const talkGroups = Array.from({ length: talkCount }, (_, i) => {
        const kChars = randInt(rng, 1, 3);
        const charUnitIds = Array.from({ length: kChars }, () => pick(rng, characterUnits).id);
        const kFix = randInt(rng, 1, 3);
        const fixtureIds = Array.from({ length: kFix }, () => randInt(rng, 1, fixCount));
        return {
          id: i + 1,
          fixtureIds,
          talkIds: [i + 1000],
          characterUnitIds: charUnitIds,
          hasHiddenTalks: false,
        };
      });

      const ownedBlueprints = blueprints
        .filter(() => rng() < 0.7)
        .map((b) => ({ mysekaiBlueprintId: b.id }));
      const craftedFixtures = fixtures
        .filter(() => rng() < 0.45)
        .map((f) => ({ mysekaiFixtureId: f.id, quantity: 1 }));
      const placedFixtures = craftedFixtures
        .filter(() => rng() < 0.25)
        .map((f) => ({ mysekaiFixtureId: f.mysekaiFixtureId }));
      const userTalks = talkGroups
        .filter(() => rng() < 0.7)
        .map((t) => [t.talkIds[0], rng() < 0.25] as [number, boolean]);

      const catalog: CatalogData = {
        characters,
        characterUnits,
        fixtures,
        blueprints,
        talkGroups,
      };
      const state: MySekaiState = {
        updatedResources: {
          userMysekaiBlueprints: ownedBlueprints,
          userMysekaiFixtures: craftedFixtures,
          userMysekaiSiteHousingLayouts: [
            { mysekaiSiteId: 1, mysekaiSiteHousingLayouts: [{ mysekaiFixtures: placedFixtures }] },
          ],
          userMysekaiCharacterTalks: userTalks,
        },
      };

      const snap = computeProgressSnapshot(catalog, state);
      const selected = characterUnits
        .filter(() => rng() < (unitCount > 30 ? 0.45 : 0.65))
        .map((u) => u.id);
      if (selected.length === 0) selected.push(characterUnits[0].id);

      const scope = pick(rng, scopes);
      const includeLocked = rng() < 0.5;

      const plan = computeVisitorPlacementPlan(snap, selected, { scope, includeLocked });
      const permutedPlan = computeVisitorPlacementPlan(snap, shuffle(rng, selected), {
        scope,
        includeLocked,
      });
      const oracle = naiveVisitorPlacementOracle(snap, selected, scope, includeLocked);

      expect(plan.alreadyCoveredTalks.map((t) => t.id)).toEqual(oracle.alreadyCoveredIds);
      expect(
        plan.steps.map((s) => ({ fixtureId: s.fixtureId, talkIds: s.newTalkGroups.map((t) => t.id) })),
      ).toEqual(oracle.steps);
      expect(plan.unmatchedTalks.map((t) => t.id)).toEqual(oracle.unmatchedIds);
      expect(plan.craftableExtraCount).toBe(oracle.craftableExtraCount);

      // Permutation invariance over selectedCharIds
      expect(permutedPlan.steps.map((s) => s.fixtureId)).toEqual(plan.steps.map((s) => s.fixtureId));
      expect(permutedPlan.newlyCoveredCount).toBe(plan.newlyCoveredCount);
      expect(permutedPlan.alreadyCoveredTalks.map((t) => t.id)).toEqual(
        plan.alreadyCoveredTalks.map((t) => t.id),
      );
    }
  });

  it('TalksView resolves Virtual Singer picker IDs matching live visits (33/39/42/49/55, not piapro 22..26)', () => {
    const realCatalog = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, '../../public/static/master/catalog-cn.min.json'),
        'utf8',
      ),
    ) as CatalogData;
    const unitByCharId = resolveVisitorPickerUnitMap(realCatalog.characterUnits || []);
    expect(unitByCharId.get(22)).toBe(33);
    expect(unitByCharId.get(23)).toBe(39);
    expect(unitByCharId.get(24)).toBe(42);
    expect(unitByCharId.get(25)).toBe(49);
    expect(unitByCharId.get(26)).toBe(55);

    const talksViewSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../views/TalksView.tsx'),
      'utf8',
    );
    expect(talksViewSrc).toMatch(/resolveVisitorPickerUnitMap/);
    expect(talksViewSrc).toMatch(/cu\.unit\s*===\s*['"]piapro['"]/);
    // And TalksView must NOT format epoch timestamps with local timezone getHours()/getMonth()
    expect(talksViewSrc).not.toMatch(/d\.getHours\(\)/);
  });
});

describe('INV-4: Beijing time monotonicity & cross-runtime +08:00 consistency', () => {
  it('formatBeijingTime and toBeijingIsoString are strictly monotonic over 100 random timestamps', () => {
    const rng = mulberry32(0x4004);
    const epochs: number[] = [];
    for (let i = 0; i < 100; i++) {
      // Spread across years 2020..2035 (whole-second precision)
      epochs.push(Math.floor(Date.UTC(2020, 0, 1) / 1000 + rng() * 15 * 365 * 86400) * 1000);
    }
    epochs.sort((a, b) => a - b);
    for (let i = 1; i < epochs.length; i++) {
      const prevFmt = formatBeijingTime(epochs[i - 1]);
      const currFmt = formatBeijingTime(epochs[i]);
      const prevIso = toBeijingIsoString(new Date(epochs[i - 1]));
      const currIso = toBeijingIsoString(new Date(epochs[i]));
      expect(prevIso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
      expect(currIso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
      if (epochs[i] > epochs[i - 1]) {
        expect(currFmt > prevFmt).toBe(true);
        expect(currIso > prevIso).toBe(true);
      } else {
        expect(currFmt).toBe(prevFmt);
      }
    }
  });
});

describe('INV-6: Haruki upload CRLF rejection & +08:00 cross-runtime parity', () => {
  it('rejects CR/LF/control chars in uploadCode on both Web/Capacitor and Electron runtimes', async () => {
    const bytes = new Uint8Array(1500).fill(5);
    const badCodes = ['abc\r\nX-Evil: 1', 'abc\ndef', 'abc\rdef', 'abc\0def'];
    for (const badCode of badCodes) {
      const postChunk = vi.fn();
      const webRes = await uploadSuiteBytes({
        bytes,
        uid: '1000000000000000001',
        uploadCode: badCode,
        postChunk,
      });
      expect(webRes.result.status).toBe('error');
      expect(postChunk).not.toHaveBeenCalled();

      const electronRes = await desktopHaruki.uploadSuiteToHaruki({
        bytes,
        uid: '1000000000000000001',
        uploadCode: badCode,
        postChunk,
      });
      expect(electronRes.status).toBe('error');
      expect(postChunk).not.toHaveBeenCalled();
    }
  });

  it('emits +08:00 Beijing ISO uploadedAt identically on both Web/Capacitor and Electron', async () => {
    const bytes = new Uint8Array(1500).fill(3);
    const postChunk = async () => ({
      status: 200,
      bodyText: '{"status":200}',
      headers: {},
      retryAfter: '',
    });
    const webRes = await uploadSuiteBytes({
      bytes,
      uid: '1000000000000000001',
      uploadCode: 'good-code',
      postChunk,
    });
    const electronRes = await desktopHaruki.uploadSuiteToHaruki({
      bytes,
      uid: '1000000000000000001',
      uploadCode: 'good-code',
      postChunk,
    });
    expect(webRes.result.uploadedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
    expect(electronRes.uploadedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
  });
});

describe('INV-7: md3 invalid hex resilience & Checkbox 27-seed WCAG contrast', () => {
  it('handles malformed hex inputs in buildMd3Tokens and pickContrastInk without NaN or crashes', () => {
    const badHexes = ['', '#', '#zzz', 'not-a-color', '#12', '#gggggg'];
    for (const bad of badHexes) {
      const ink = pickContrastInk(bad);
      expect(['#111114', '#ffffff']).toContain(ink);
      for (const mode of ['light', 'dark'] as const) {
        const tokens = buildMd3Tokens(bad, mode);
        for (const [k, v] of Object.entries(tokens)) {
          expect(v, `Token ${k} for ${bad} (${mode})`).not.toContain('NaN');
        }
      }
    }
  });

  it('renders Checkbox checkmarks with >= 4.4:1 contrast across ALL 27 character seeds', () => {
    for (const seed of THEME_SEEDS) {
      const html = renderToStaticMarkup(
        React.createElement(Checkbox, {
          checked: true,
          onChange: () => {},
          color: seed.color,
          label: seed.name,
        }),
      );
      // Extract rendered stroke/color of checkmark SVG
      const svgMatch = html.match(/<svg[\s\S]*?<\/svg>/);
      expect(svgMatch, `Checkbox for ${seed.name} should render check SVG`).not.toBeNull();
      const svgHtml = svgMatch![0];
      const expectedInk = pickContrastInk(seed.color);
      expect(svgHtml, `Checkbox SVG for ${seed.name} (${seed.color}) must not hardcode text-white`).not.toContain(
        'text-white',
      );
      const colorMatch = svgHtml.match(/color:(#[0-9a-fA-F]{6})|stroke="(#[0-9a-fA-F]{6})"/);
      const actualInk = colorMatch?.[1] || colorMatch?.[2] || '#ffffff';
      expect(actualInk.toLowerCase()).toBe(expectedInk.toLowerCase());
      expect(contrastRatio(actualInk, seed.color)).toBeGreaterThanOrEqual(4.4);
    }
  });

  it('auto-flips GlassSelect menu above trigger on narrow mobile viewports so it never overlaps bottom dock', () => {
    // Desktop with plenty of space below -> opens downward
    const desktopPos = computeSelectMenuPosition(
      { left: 434, top: 432, bottom: 480, width: 208 },
      { width: 1280, height: 900 },
    );
    expect(desktopPos.placement).toBe('bottom');
    expect(desktopPos.top).toBe(488);
    expect(desktopPos.maxHeight).toBe(288);

    // Mobile 390x844 with bottom dock starting at y=754 -> flips upward cleanly
    const mobilePos = computeSelectMenuPosition(
      { left: 200, top: 568, bottom: 616, width: 174 },
      { width: 390, height: 844 },
      { bottomObstructionTop: 754 },
    );
    expect(mobilePos.placement).toBe('top');
    expect(mobilePos.bottom).toBe(844 - 568 + 8);
    expect(mobilePos.left).toBe(200);
    expect(mobilePos.width).toBe(174);
    expect(mobilePos.maxHeight).toBe(288);

    // Horizontal clamp when trigger is near right viewport edge
    const edgePos = computeSelectMenuPosition(
      { left: 320, top: 200, bottom: 248, width: 174 },
      { width: 390, height: 844 },
    );
    expect(edgePos.left + edgePos.width).toBeLessThanOrEqual(390 - 8);
  });
});

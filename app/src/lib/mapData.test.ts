import { describe, expect, it } from 'vitest';
import { getAllMaterials, BG_CAL, colorForMaterial, dropQuantity, resourceKey, summarizeSite, TYPE_CN } from './mapData';
import type { MasterData, MySekaiState } from '../types/mysekai';

describe('mapData', () => {
  it('keeps resource types isolated for same resourceId', () => {
    const k1 = resourceKey({ resourceType: 'material', resourceId: 201 });
    const k2 = resourceKey({ resourceType: 'mysekai_material', resourceId: 201 });
    expect(k1).toBe('material:201');
    expect(k2).toBe('mysekai_material:201');
    expect(k1).not.toBe(k2);
  });

  it('handles missing or invalid quantities as 1 while preserving 0+', () => {
    expect(dropQuantity({})).toBe(1);
    expect(dropQuantity({ quantity: 30 })).toBe(30);
    expect(dropQuantity({ quantity: 0 })).toBe(0);
    expect(dropQuantity({ quantity: -5 })).toBe(1);
  });

  it('summarizes site drops without mixing material:201 and mysekai_material:201', () => {
    const master: MasterData = {
      mysekaiMaterials: [{ id: 201, name: '其他材料' }],
      mysekaiSiteHarvestFixtures: [{ id: 10, mysekaiSiteHarvestFixtureType: 'plant' }],
    };
    const state: MySekaiState = {
      updatedResources: {
        userMysekaiHarvestMaps: [
          {
            mysekaiSiteId: 5,
            userMysekaiSiteHarvestFixtures: [{ mysekaiSiteHarvestFixtureId: 10, positionX: 1, positionZ: 2 }],
            userMysekaiSiteHarvestResourceDrops: [
              { resourceType: 'material', resourceId: 201, quantity: 30, positionX: 1, positionZ: 2 },
              { resourceType: 'mysekai_material', resourceId: 201, quantity: 999, positionX: 9, positionZ: 9 },
            ],
          },
        ],
      },
    };
    const summary = summarizeSite(master, state, 5, ['material:201']);
    expect(summary.materialCounts['material:201']).toBe(30);
    expect(Object.keys(summary.highDropsByPos)).toEqual(['1,2']);
    expect(BG_CAL[8].a).toBe(31.3038);
  });

  it('preserves the first icon and ordered unique points when selected drops overlap', () => {
    const master = { mysekaiMaterials: [{ id: 1, name: '木头' }, { id: 2, name: '石头' }] };
    const drops = [1, 2, 1, 1, 3].map((resourceId, i) => ({
      resourceId, positionX: i < 3 ? 2 : -1, positionZ: 3, quantity: i === 4 ? 0 : 2,
    }));
    const state = { updatedResources: { userMysekaiHarvestMaps: [
      { mysekaiSiteId: 5, userMysekaiSiteHarvestResourceDrops: drops },
    ] } };
    const keys = ['mysekai_material:2', 'mysekai_material:1'];
    const summary = summarizeSite(master, state, 5, keys);
    expect(summary.selectedPoints.get(keys[1])).toEqual(new Set(['(2,3)', '(-1,3)']));
    expect(summary.highDropsByPos['2,3'].mat?.name).toBe('木头');
    expect(summary.highDropsByPos['2,3'].count).toBe(6);
    expect(summary.uniqueResources).toBe(3);
    expect(summary.uniquePoints).toBe(2);
    expect(summarizeSite(master, state, 6, keys).selectedPoints.get(keys[1])?.size).toBe(0);
  });

  it('uses only remaining drops for quantities, highlights and details, with one fixture per coordinate', () => {
    const fixture = (positionX: number, status: string) => ({
      positionX, positionZ: 0, userMysekaiSiteHarvestFixtureStatus: status,
    });
    const fixtures = [
      fixture(1, 'destroyed'), fixture(1, 'spawned'), fixture(2, 'harvested'),
      fixture(3, 'destroyed'), fixture(NaN, 'spawned'),
    ];
    const drop = (positionX: number, quantity?: number, resourceId = 1) => ({
      positionX, positionZ: 0, resourceId, quantity,
    });
    const drops = [
      drop(1, 5), drop(1, 2), drop(1, 4, 2), drop(1, 0),
      drop(2, 7), drop(3, 8), drop(4, 0), drop(5), drop(Infinity, 5),
      { ...drop(1, 10), resourceType: 'material' },
    ];
    const master = { mysekaiMaterials: [{ id: 1, name: '木头' }, { id: 2, name: '石头' }] };
    const keys = ['mysekai_material:1', 'mysekai_material:2'];
    for (const reversed of [false, true]) {
      const site = {
        mysekaiSiteId: 5,
        userMysekaiSiteHarvestFixtures: reversed ? [...fixtures].reverse() : fixtures,
        userMysekaiSiteHarvestResourceDrops: reversed ? [...drops].reverse() : drops,
      };
      const state = { updatedResources: { userMysekaiHarvestMaps: [site] } };
      const before = structuredClone(state);
      const summary = summarizeSite(master, state, 5, keys);
      expect(summary.materialCounts).toEqual({ [keys[0]]: 8, [keys[1]]: 4, 'material:1': 10 });
      expect(summary.selectedPoints.get(keys[0])).toEqual(new Set(['(1,0)', '(5,0)']));
      expect(summary.selectedPoints.get(keys[1])).toEqual(new Set(['(1,0)']));
      expect(Object.keys(summary.highDropsByPos).sort()).toEqual(['1,0', '5,0']);
      expect(summary.highDropsByPos['1,0'].count).toBe(11);
      expect(summary.fixtures.filter(f => f.positionX === 1)).toEqual([fixtures[1]]);
      expect(summary.fixtures.every(f => Number.isFinite(f.positionX))).toBe(true);
      expect([...summary.dropsByPos.keys()].sort()).toEqual(['1,0', '5,0']);
      expect(summary.dropsByPos.get('1,0')?.map(dropQuantity).sort((a, b) => a - b)).toEqual([2, 4, 5, 10]);
      summary.fixtures.length = 0;
      summary.dropsByPos.get('1,0')!.length = 0;
      const next = summarizeSite(master, state, 5, []);
      expect(next.fixtures).toContainEqual(fixtures[1]);
      expect(next.dropsByPos.get('1,0')).toHaveLength(4);
      expect(state).toEqual(before);
    }
  });

  it('supports birthday_plant and new material type colors', () => {
    expect(TYPE_CN.birthday_plant).toBe('生日祝福花');
    expect(colorForMaterial({ id: 70, name: '志步的祝福之花', mysekaiMaterialType: 'birthday_party' })).toBe('#f48fb1');
    expect(colorForMaterial({ id: 94, name: '太空零件', mysekaiMaterialType: 'junk' })).toBe('#b0bec5');
  });

  it('skips negative, NaN, Infinity, and fractional drop quantities and survives primitive states', () => {
    const master: MasterData = { mysekaiMaterials: [{ id: 1, name: '木头' }] };
    const state: MySekaiState = {
      updatedResources: {
        userMysekaiHarvestMaps: [{
          mysekaiSiteId: 5,
          userMysekaiSiteHarvestResourceDrops: [
            { resourceId: 1, positionX: 1, positionZ: 0, quantity: -2 },
            { resourceId: 1, positionX: 1, positionZ: 0, quantity: NaN },
            { resourceId: 1, positionX: 1, positionZ: 0, quantity: Infinity },
            { resourceId: 1, positionX: 1, positionZ: 0, quantity: 1.5 },
            { resourceId: 1, positionX: 2, positionZ: 0, quantity: 3 },
          ],
        }],
      },
    };
    const summary = summarizeSite(master, state, 5, ['mysekai_material:1']);
    expect(summary.materialCounts['mysekai_material:1']).toBe(3);
    expect(Object.keys(summary.highDropsByPos)).toEqual(['2,0']);

    for (const bad of ['corrupt', 123, true, []]) {
      expect(() => summarizeSite(master, bad as unknown as MySekaiState, 5, ['mysekai_material:1'])).not.toThrow();
    }
  });
});

it('keeps CN event drops out of the JP material index for the same master', () => {
  const master: MasterData = {};
  const event = expect.objectContaining({ iconAssetbundleName: 'cn_event_melody_drop_201' });
  expect(getAllMaterials(master)).toContainEqual(event);
  expect(getAllMaterials(master, 'jp')).not.toContainEqual(event);
  expect(getAllMaterials(master, 'cn')).toContainEqual(event);
});

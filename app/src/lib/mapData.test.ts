import { describe, expect, it } from 'vitest';
import { BG_CAL, colorForMaterial, dropQuantity, resourceKey, summarizeSite, TYPE_CN } from './mapData';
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

  it('supports birthday_plant and new material type colors', () => {
    expect(TYPE_CN.birthday_plant).toBe('生日祝福花');
    expect(colorForMaterial({ id: 70, name: '志步的祝福之花', mysekaiMaterialType: 'birthday_party' })).toBe('#f48fb1');
    expect(colorForMaterial({ id: 94, name: '太空零件', mysekaiMaterialType: 'junk' })).toBe('#b0bec5');
  });
});

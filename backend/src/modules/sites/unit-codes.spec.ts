import { SiteKind } from './site.entity';
import { apartmentCode, floorLabel, heightLabel, houseCode } from './unit-codes';

describe('home and floor names', () => {
  it('names homes by block, floor and door', () => {
    expect(apartmentCode(SiteKind.Compound, 'B', 7, 4)).toBe('B-0704');
    expect(apartmentCode(SiteKind.Building, 'MAIN', 7, 4)).toBe('0704');
    expect(apartmentCode(SiteKind.Building, 'MAIN', 0, 12)).toBe('0012');
    expect(apartmentCode(SiteKind.Building, 'MAIN', -1, 2)).toBe('B102');
    expect(houseCode('V', 5)).toBe('V-05');
    expect(houseCode('V', 120)).toBe('V-120');
  });

  it('describes floors and building height', () => {
    expect([-2, 0, 7].map(floorLabel)).toEqual(['Basement 2', 'Ground floor', 'Floor 7']);
    expect(heightLabel(15, 2)).toBe('G+15, 2 basements');
    expect(heightLabel(4, 1)).toBe('G+4, 1 basement');
    expect(heightLabel(0, 0)).toBe('G');
  });
});

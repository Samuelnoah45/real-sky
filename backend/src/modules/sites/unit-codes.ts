import { SiteKind } from './site.entity';

// How homes and floors are named.

// 0 is "Ground floor", -2 is "Basement 2", 7 is "Floor 7".
export function floorLabel(number: number): string {
  if (number === 0) return 'Ground floor';
  return number < 0 ? `Basement ${-number}` : `Floor ${number}`;
}

// "G+15, 2 basements", the way buildings are described in Ethiopia.
export function heightLabel(floorsAbove: number, basements: number): string {
  const base = floorsAbove === 0 ? 'G' : `G+${floorsAbove}`;
  return basements ? `${base}, ${basements} basement${basements > 1 ? 's' : ''}` : base;
}

const two = (n: number) => String(n).padStart(2, '0');

// Floor and door number, two digits each, with the block in front inside a compound:
// B-0704 is block B, floor 7, door 4. The first basement's door 2 is B102.
export function apartmentCode(siteKind: SiteKind, buildingCode: string, floor: number, door: number): string {
  const level = floor < 0 ? `B${-floor}` : two(floor);
  const code = `${level}${two(door)}`;
  return siteKind === SiteKind.Compound ? `${buildingCode}-${code}` : code;
}

export const houseCode = (prefix: string, number: number) => `${prefix}-${two(number)}`;

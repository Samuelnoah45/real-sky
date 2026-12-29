export const money = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('en-US', { maximumFractionDigits: 0 })} ETB`);
// 12,500,000 becomes 12.5M, for narrow places like board columns.
export const shortMoney = (n: number) => `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} ETB`;

export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

// <input type="datetime-local"> works in the browser's own time; the API takes UTC.
const pad = (n: number) => String(n).padStart(2, '0');
export function toInput(value: string | Date): string {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromInput = (value: string) => new Date(value).toISOString();
// A time on a later day, on the hour, as a starting point for a form.
export function laterDay(days: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return toInput(d);
}

// Turns empty strings from form fields into null, or drops them.
export const nullIfBlank = <T extends object>(form: T) => Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]));
export const dropBlank = <T extends object>(form: T) => Object.fromEntries(Object.entries(form).filter(([, v]) => v !== '' && v !== null && v !== undefined));
// Today's date in Addis Ababa, as the API counts it.
export const todayInAddis = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
// Amounts are compared in santim, so 0.1 + 0.2 is 0.3.
export const santim = (n: number) => Math.round(n * 100);
export const exactMoney = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ETB`);

export const numberOrNull = (v: string | number) => (v === '' ? null : Number(v));

interface PlaceLike {
  site: { name: string } | null;
  building: { name: string } | null;
  unit: { code: string } | null;
}
export const placeText = (p: PlaceLike) => [p.unit?.code ?? p.building?.name, p.site?.name].filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join(', ');

import { Customer } from '../../customers/customer.entity';

// The part of a customer that comes along with a lead, follow-up or visit. Whoever sees
// one of those can call the customer, even when the customer record belongs to someone else.
export const customerCard = (c: Customer | undefined | null) => c && { id: c.id, fullName: c.fullName, phone: c.phone, email: c.email };

interface PlaceRelations {
  site?: { id: string; name: string } | null;
  building?: { id: string; name: string } | null;
  unit?: { id: string; code: string; kind: string; status: string; price: number | null } | null;
}
export const placeCard = (r: PlaceRelations) => ({
  site: r.site ? { id: r.site.id, name: r.site.name } : null,
  building: r.building ? { id: r.building.id, name: r.building.name } : null,
  unit: r.unit ? { id: r.unit.id, code: r.unit.code, kind: r.unit.kind, status: r.unit.status, price: r.unit.price } : null,
});

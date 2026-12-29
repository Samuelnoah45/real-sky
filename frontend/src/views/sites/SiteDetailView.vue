<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { Building, Floor, FloorUse, Unit, UnitCounts, UnitKind, UnitType } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import PersonSelect from '@/components/tracking/PersonSelect.vue';
import { day, dropBlank, money, nullIfBlank, numberOrNull, shortMoney } from '@/lib/format';
import { BUILD_STATUSES, FLOOR_USES, HOUSE_KINDS, SITE_KINDS, UNIT_KINDS, UNIT_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const org = useOrgStore();
const store = useSitesStore();
const error = ref('');
const notice = ref('');
const canManage = computed(() => auth.can('sites.manage'));
const canPlace = computed(() => auth.can('users.update'));

const site = computed(() => store.details[props.id]);
const homes = computed(() => store.homes[props.id] ?? []);
const houses = computed(() => homes.value.filter((u) => !u.floorId));
const onFloor = (floorId: string) => homes.value.filter((u) => u.floorId === floorId);
const typeName = (id: string | null) => site.value?.unitTypes.find((t) => t.id === id)?.name;

type Dialog =
  | { kind: 'site' }
  | { kind: 'building'; item?: Building }
  | { kind: 'type'; item?: UnitType }
  | { kind: 'apartments'; item: Building }
  | { kind: 'houses' }
  | { kind: 'home'; floor?: Floor; item?: Unit }
  | { kind: 'people' };
const dialog = ref<Dialog | null>(null);
const form = reactive<Record<string, any>>({});

const load = () => store.open(props.id);
onMounted(() => Promise.all([load(), org.load()]).catch((e) => (error.value = errorText(e))));

function open(next: Dialog, fields: Record<string, unknown>) {
  for (const key of Object.keys(form)) delete form[key];
  Object.assign(form, fields);
  error.value = '';
  notice.value = '';
  dialog.value = next;
}
async function run(action: () => Promise<unknown>, done = '') {
  error.value = '';
  try {
    const result = await action();
    dialog.value = null;
    notice.value = done || (result as { created?: number })?.created ? done || `Added ${(result as { created: number }).created} homes.` : '';
    await load();
  } catch (e) {
    error.value = errorText(e);
  }
}

// ---------- opening the forms ----------
const openSite = () => {
  const s = site.value;
  open({ kind: 'site' }, { name: s.name, code: s.code, status: s.status, city: s.city ?? '', subCity: s.subCity ?? '', address: s.address ?? '', expectedCompletionOn: s.expectedCompletionOn ?? '', sharedAreas: s.sharedAreas.join(', '), description: s.description ?? '', isActive: s.isActive });
};
const openBuilding = (b?: Building) =>
  open({ kind: 'building', item: b }, {
    name: b?.name ?? '', code: b?.code ?? '', floorsAbove: b?.floorsAbove ?? 5, basements: b?.basements ?? 0, status: b?.status ?? 'planning', completionPercent: b?.completionPercent ?? 0, expectedCompletionOn: b?.expectedCompletionOn ?? '',
  });
const openType = (t?: UnitType) =>
  open({ kind: 'type', item: t }, {
    name: t?.name ?? '', kind: t?.kind ?? 'apartment', bedrooms: t?.bedrooms ?? '', bathrooms: t?.bathrooms ?? '', sizeM2: t?.sizeM2 ?? '', plotAreaM2: t?.plotAreaM2 ?? '', storeys: t?.storeys ?? '', price: t?.price ?? '',
  });
const openHome = (item?: Unit, floor?: Floor) =>
  open({ kind: 'home', item, floor }, { code: item?.code ?? '', unitTypeId: item?.unitTypeId ?? '', price: item?.price ?? '', sizeM2: item?.sizeM2 ?? '', bedrooms: item?.bedrooms ?? '', status: item?.status ?? 'available' });

const floorTypes = computed(() => site.value.unitTypes.filter((t) => !HOUSE_KINDS.includes(t.kind)));
const houseTypes = computed(() => site.value.unitTypes.filter((t) => HOUSE_KINDS.includes(t.kind)));
const formTypes = computed(() => (dialog.value?.kind === 'home' && (dialog.value.floor || dialog.value.item?.floorId) ? floorTypes.value : houseTypes.value));
const isHouse = computed(() => HOUSE_KINDS.includes(form.kind as UnitKind));

// ---------- saving ----------
const saveSite = () =>
  run(() => api.patch(`/sites/${props.id}`, { ...nullIfBlank(form), sharedAreas: String(form.sharedAreas).split(',').map((s) => s.trim()).filter(Boolean) }), 'Saved.');
const saveBuilding = (b?: Building) => run(() => (b ? api.patch(`/buildings/${b.id}`, nullIfBlank(form)) : api.post(`/sites/${props.id}/buildings`, dropBlank(form))), 'Saved.');
function saveType(t?: UnitType) {
  const body = { name: form.name, kind: form.kind, bedrooms: numberOrNull(form.bedrooms), bathrooms: numberOrNull(form.bathrooms), sizeM2: numberOrNull(form.sizeM2), price: numberOrNull(form.price), plotAreaM2: isHouse.value ? numberOrNull(form.plotAreaM2) : null, storeys: isHouse.value ? numberOrNull(form.storeys) : null };
  return run(() => (t ? api.patch(`/unit-types/${t.id}`, body) : api.post(`/sites/${props.id}/unit-types`, body)), 'Saved.');
}
const addApartments = (b: Building) => run(() => api.post(`/buildings/${b.id}/units`, { fromFloor: form.fromFloor, toFloor: form.toFloor, unitTypeIds: form.doors }));
const addHouses = () => run(() => api.post(`/sites/${props.id}/houses`, form));
function saveHome(item?: Unit, floor?: Floor) {
  const body = { code: form.code, unitTypeId: form.unitTypeId || null, price: numberOrNull(form.price), sizeM2: numberOrNull(form.sizeM2), bedrooms: numberOrNull(form.bedrooms) };
  return run(
    () => (item ? api.patch(`/units/${item.id}`, { ...body, status: form.status }) : api.post(`/sites/${props.id}/units`, { ...dropBlank(body), floorId: floor?.id, ...(floor ? {} : { kind: site.value.unitTypes.find((t) => t.id === form.unitTypeId)?.kind ?? 'villa' }) })),
    'Saved.',
  );
}
const removeHome = (u: Unit) => confirm(`Delete ${u.code}?`) && run(() => api.delete(`/units/${u.id}`), `Deleted ${u.code}.`);
const removeBuilding = (b: Building) => confirm(`Remove ${b.name}?`) && run(() => api.delete(`/buildings/${b.id}`), `Removed ${b.name}.`);
const removeType = (t: UnitType) => confirm(`Remove the type ${t.name}?`) && run(() => api.delete(`/unit-types/${t.id}`), `Removed ${t.name}.`);
const setUse = (f: Floor, e: Event) => run(() => api.patch(`/floors/${f.id}`, { use: (e.target as HTMLSelectElement).value as FloorUse }));
const addPeople = () => run(() => api.post(`/sites/${props.id}/members`, form.teamId ? { teamId: form.teamId } : { userIds: [form.userId] }));
const removePerson = (userId: string, name: string) => confirm(`Take ${name} off this site? Their leads stay with them.`) && run(() => api.delete(`/sites/${props.id}/members/${userId}`));

const statusText = (u: Unit) => UNIT_STATUSES[u.status];
const countText = (c: UnitCounts) => (Object.keys(UNIT_STATUSES) as (keyof UnitCounts)[]).filter((s) => c[s]).map((s) => `${c[s]} ${UNIT_STATUSES[s].toLowerCase()}`).join(' · ') || 'No homes yet';
</script>

<template>
  <div>
    <p><RouterLink to="/sites">← All sites</RouterLink></p>
    <p v-if="error && !dialog" class="error">{{ error }}</p>
    <p v-if="notice" class="success">{{ notice }}</p>
    <template v-if="site">
      <div class="page-header">
        <div>
          <h2>{{ site.name }} <span class="muted small">{{ site.code }}</span></h2>
          <p class="muted">
            {{ SITE_KINDS[site.kind] }} · {{ BUILD_STATUSES[site.status] }}
            <template v-if="site.expectedCompletionOn"> · ready {{ day(site.expectedCompletionOn) }}</template>
            <template v-if="site.subCity || site.city"> · {{ [site.address, site.subCity, site.city].filter(Boolean).join(', ') }}</template>
          </p>
        </div>
        <button v-if="canManage" class="btn" @click="openSite">Edit site</button>
      </div>

      <p>
        {{ countText(site.units) }}
        <span v-if="site.sharedAreas.length" class="muted"><br />Shared: {{ site.sharedAreas.join(', ') }}</span>
      </p>
      <p v-if="site.description" class="muted">{{ site.description }}</p>

      <div class="stack">
        <div class="legend">
          <span v-for="(label, status) in UNIT_STATUSES" :key="status"><i :class="`home-${status}`" /> {{ label }}</span>
        </div>

        <div class="card">
          <div class="page-header">
            <h3>Home types</h3>
            <button v-if="canManage" class="btn" @click="openType()">Add type</button>
          </div>
          <p v-if="!site.unitTypes.length" class="muted">Start here: a type is a layout you sell many times, such as "2 bedroom, 95 m²".</p>
          <table v-else>
            <thead><tr><th>Type</th><th class="num">Bedrooms</th><th>Size</th><th class="num">Starting price</th><th>Homes</th><th></th></tr></thead>
            <tbody>
              <tr v-for="t in site.unitTypes" :key="t.id">
                <td><strong>{{ t.name }}</strong><div class="muted small">{{ UNIT_KINDS[t.kind] }}</div></td>
                <td class="num">{{ t.bedrooms ?? '—' }}</td>
                <td>{{ t.sizeM2 ? `${t.sizeM2} m²` : '—' }}<div v-if="t.plotAreaM2" class="muted small">on {{ t.plotAreaM2 }} m² of land</div></td>
                <td class="num">{{ money(t.price) }}</td>
                <td class="small">{{ countText(t.units) }}</td>
                <td v-if="canManage" class="nowrap"><button class="btn-link" @click="openType(t)">Edit</button><button class="btn-link danger" @click="removeType(t)">Remove</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-for="b in site.buildings" :key="b.id" class="card">
          <div class="page-header">
            <div>
              <h3>{{ b.name }}</h3>
              <div class="muted small">{{ b.height }} · {{ BUILD_STATUSES[b.status] }}, {{ b.completionPercent }}% built · {{ countText(b.units) }}</div>
            </div>
            <div v-if="canManage" class="row wrap">
              <button class="btn" :disabled="!floorTypes.length" :title="floorTypes.length ? '' : 'Add a home type first'" @click="open({ kind: 'apartments', item: b }, { fromFloor: 1, toFloor: b.floorsAbove, doors: [floorTypes[0].id] })">Add homes by floor</button>
              <button class="btn-link" @click="openBuilding(b)">Edit</button>
              <button v-if="site.kind === 'compound'" class="btn-link danger" @click="removeBuilding(b)">Remove</button>
            </div>
          </div>
          <div v-for="f in b.floors" :key="f.id" class="floor">
            <div class="floor-name">
              <span>{{ f.label }}</span>
              <select v-if="canManage" :value="f.use" :aria-label="`Use of ${f.label}`" @change="setUse(f, $event)"><option v-for="(label, use) in FLOOR_USES" :key="use" :value="use">{{ label }}</option></select>
              <span v-else class="muted small">{{ FLOOR_USES[f.use] }}</span>
            </div>
            <div class="homes">
              <component
                :is="canManage ? 'button' : 'span'"
                v-for="u in onFloor(f.id)"
                :key="u.id"
                class="home"
                :class="`home-${u.status}`"
                :title="[statusText(u), typeName(u.unitTypeId), u.price ? money(u.price) : ''].filter(Boolean).join(' · ')"
                @click="canManage && openHome(u)"
              >
                {{ u.code }}<small v-if="u.price">{{ shortMoney(u.price) }}</small>
              </component>
              <button v-if="canManage && (f.use === 'homes' || f.use === 'shops')" class="icon-btn" type="button" :aria-label="`Add a home on ${f.label}`" :title="`Add a home on ${f.label}`" @click="openHome(undefined, f)"><Plus class="icon" /></button>
            </div>
          </div>
        </div>
        <div v-if="site.kind === 'compound' && canManage"><button class="btn" @click="openBuilding()">Add a block</button></div>

        <div v-if="site.kind === 'compound'" class="card">
          <div class="page-header">
            <h3>Villas and houses</h3>
            <button v-if="canManage" class="btn" :disabled="!houseTypes.length" :title="houseTypes.length ? '' : 'Add a villa or house type first'" @click="open({ kind: 'houses' }, { unitTypeId: houseTypes[0].id, prefix: 'V', from: houses.length + 1, count: 10 })">Add houses</button>
          </div>
          <p v-if="!houses.length" class="muted">None at this site.</p>
          <div class="homes">
            <component :is="canManage ? 'button' : 'span'" v-for="u in houses" :key="u.id" class="home" :class="`home-${u.status}`" :title="[statusText(u), typeName(u.unitTypeId)].filter(Boolean).join(' · ')" @click="canManage && openHome(u)">
              {{ u.code }}<small v-if="u.price">{{ shortMoney(u.price) }}</small>
            </component>
          </div>
        </div>

        <div class="card">
          <div class="page-header">
            <h3>Salespeople at this site</h3>
            <button v-if="canPlace" class="btn" @click="open({ kind: 'people' }, { userId: '', teamId: '' })">Add people</button>
          </div>
          <p v-if="!site.members.length" class="muted">No one sells here yet.</p>
          <table v-else>
            <tbody>
              <tr v-for="m in site.members" :key="m.id">
                <td><RouterLink v-if="auth.can('users.read')" :to="`/users/${m.id}`">{{ m.fullName }}</RouterLink><span v-else>{{ m.fullName }}</span></td>
                <td>{{ m.role }}</td>
                <td>{{ [m.team, m.branch].filter(Boolean).join(', ') || '—' }}</td>
                <td>{{ m.phone ?? '' }}</td>
                <td v-if="canPlace"><button class="btn-link danger" @click="removePerson(m.id, m.fullName)">Take off</button></td>
              </tr>
            </tbody>
          </table>
          <p class="muted small">One person can sell at several sites.</p>
        </div>
      </div>

      <!-- Forms -->
      <AppModal v-if="dialog?.kind === 'site'" title="Edit site" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="saveSite">
          <label>Name <input v-model="form.name" required /></label>
          <label>Short code <input v-model="form.code" required maxlength="12" /></label>
          <label>City <input v-model="form.city" /></label>
          <label>Sub-city <input v-model="form.subCity" /></label>
          <label>Address <input v-model="form.address" /></label>
          <label>Building work <select v-model="form.status"><option v-for="(label, status) in BUILD_STATUSES" :key="status" :value="status">{{ label }}</option></select></label>
          <label>Ready on <input v-model="form.expectedCompletionOn" type="date" /></label>
          <label class="span-2">Shared areas, separated by commas <input v-model="form.sharedAreas" placeholder="Parking, generator, playground, guards" /></label>
          <label class="span-2">Description <textarea v-model="form.description" rows="3" /></label>
          <label class="check span-2"><input v-model="form.isActive" type="checkbox" /> We sell here now</label>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'building'" :title="dialog.item ? `Edit ${dialog.item.name}` : 'Add a block'" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="saveBuilding(dialog.item)">
          <label>Name <input v-model="form.name" required placeholder="Block B" /></label>
          <label v-if="site.kind === 'compound'">Code, used in home numbers <input v-model="form.code" required maxlength="12" placeholder="B" /></label>
          <label>Floors above ground (15 for G+15) <input v-model.number="form.floorsAbove" type="number" min="0" max="100" required /></label>
          <label>Basements <input v-model.number="form.basements" type="number" min="0" max="10" required /></label>
          <label>Building work <select v-model="form.status"><option v-for="(label, status) in BUILD_STATUSES" :key="status" :value="status">{{ label }}</option></select></label>
          <label>Built so far (%) <input v-model.number="form.completionPercent" type="number" min="0" max="100" required /></label>
          <label>Ready on <input v-model="form.expectedCompletionOn" type="date" /></label>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'type'" :title="dialog.item ? `Edit ${dialog.item.name}` : 'Add a home type'" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="saveType(dialog.item)">
          <label>Name <input v-model="form.name" required placeholder="2 bedroom, type A" /></label>
          <label>Kind <select v-model="form.kind"><option v-for="(label, kind) in UNIT_KINDS" :key="kind" :value="kind">{{ label }}</option></select></label>
          <label>Bedrooms <input v-model="form.bedrooms" type="number" min="0" max="20" /></label>
          <label>Bathrooms <input v-model="form.bathrooms" type="number" min="0" max="20" /></label>
          <label>Size (m²) <input v-model="form.sizeM2" type="number" min="0" step="any" /></label>
          <label>Starting price (ETB) <input v-model="form.price" type="number" min="0" step="any" /></label>
          <template v-if="isHouse">
            <label>Land (m²) <input v-model="form.plotAreaM2" type="number" min="0" step="any" /></label>
            <label>Floors inside (2 for G+1) <input v-model="form.storeys" type="number" min="1" max="10" /></label>
          </template>
          <p v-if="dialog.item" class="muted small span-2">Homes already added keep their size and price.</p>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'apartments'" :title="`Add homes to ${dialog.item.name}`" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="addApartments(dialog.item)">
          <label>From <select v-model="form.fromFloor"><option v-for="f in [...dialog.item.floors].reverse()" :key="f.id" :value="f.number">{{ f.label }}</option></select></label>
          <label>To <select v-model="form.toFloor"><option v-for="f in [...dialog.item.floors].reverse()" :key="f.id" :value="f.number">{{ f.label }}</option></select></label>
          <p class="muted small span-2">What is behind each door? Every floor gets the same doors.</p>
          <label v-for="(_, i) in form.doors" :key="i">
            Door {{ i + 1 }}
            <select v-model="form.doors[i]"><option v-for="t in floorTypes" :key="t.id" :value="t.id">{{ t.name }}</option></select>
          </label>
          <div class="row span-2">
            <button type="button" class="btn" @click="form.doors.push(form.doors[form.doors.length - 1])">Add a door</button>
            <button v-if="form.doors.length > 1" type="button" class="btn-link" @click="form.doors.pop()">Remove the last</button>
          </div>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Add {{ Math.max(0, form.toFloor - form.fromFloor + 1) * form.doors.length }} homes</button></div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'houses'" title="Add houses" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="addHouses">
          <label>Type <select v-model="form.unitTypeId"><option v-for="t in houseTypes" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
          <label>Letter in front <input v-model="form.prefix" required maxlength="6" /></label>
          <label>First number <input v-model.number="form.from" type="number" min="1" required /></label>
          <label>How many <input v-model.number="form.count" type="number" min="1" max="500" required /></label>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Add</button></div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'home'" :title="dialog.item ? dialog.item.code : `Add a home on ${dialog.floor?.label}`" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="saveHome(dialog.item, dialog.floor)">
          <label>Number <input v-model="form.code" required maxlength="30" /></label>
          <label>Type <select v-model="form.unitTypeId"><option value="">None</option><option v-for="t in formTypes" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
          <label>Bedrooms <input v-model="form.bedrooms" type="number" min="0" max="20" /></label>
          <label>Size (m²) <input v-model="form.sizeM2" type="number" min="0" step="any" /></label>
          <label>Price (ETB) <input v-model="form.price" type="number" min="0" step="any" /></label>
          <label v-if="dialog.item">Status <select v-model="form.status"><option v-for="(label, status) in UNIT_STATUSES" :key="status" :value="status">{{ label }}</option></select></label>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2">
            <button v-if="dialog.item" type="button" class="btn btn-danger" @click="removeHome(dialog.item)">Delete</button>
            <button class="btn btn-primary">Save</button>
          </div>
        </form>
      </AppModal>

      <AppModal v-if="dialog?.kind === 'people'" title="Who sells here?" @close="dialog = null">
        <form class="form" @submit.prevent="addPeople">
          <label>A whole team <select v-model="form.teamId"><option value="">Pick a team</option><option v-for="t in org.teams" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
          <label v-if="!form.teamId">Or one person <PersonSelect v-model="form.userId" required /></label>
          <p v-if="error" class="error">{{ error }}</p>
          <div class="actions"><button class="btn btn-primary">Add</button></div>
        </form>
      </AppModal>
    </template>
  </div>
</template>

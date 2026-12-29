<script setup lang="ts">
import { Contact, Plus } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { errorText } from '@/api/client';
import type { Customer } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank } from '@/lib/format';
import { useCustomersStore } from '@/stores';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const store = useCustomersStore();
const auth = useAuthStore();
const org = useOrgStore();
const router = useRouter();
const search = ref('');
const seesOthers = computed(() => auth.can('customers.read', 'team'));
onMounted(() => Promise.all([store.fetchAll(), org.load()]));

// Matches a phone number however it's typed: 0911... finds +251911...
const digits = (s: string | null) => (s ?? '').replace(/\D/g, '').replace(/^(251|0)/, '');
const shown = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return store.items;
  const number = digits(q);
  return store.items.filter((c) => c.fullName.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || (number.length > 2 && digits(c.phone).includes(number)));
});

const adding = ref(false);
const form = reactive({ fullName: '', phone: '', email: '', type: 'buyer', notes: '' });
const error = ref('');
async function add() {
  error.value = '';
  try {
    const created = await store.create(dropBlank(form) as Partial<Customer>);
    router.push(`/customers/${created.id}`);
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Customers</h2>
        <p class="muted">Buyers and sellers.</p>
      </div>
      <button v-if="auth.can('customers.create')" class="btn btn-primary" @click="adding = true"><Plus class="icon" /> Add customer</button>
    </div>
    <div class="toolbar"><input v-model="search" type="search" placeholder="Search name, phone or email" /></div>
    <div class="card flush">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <div v-else-if="!store.items.length" class="empty">
        <Contact class="icon" />
        <strong>No customers yet</strong>
        <span>People you work with appear here once they are added.</span>
      </div>
      <p v-else-if="!shown.length" class="muted">No one matches.</p>
      <table v-else>
        <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Type</th><th v-if="seesOthers">Salesperson</th></tr></thead>
        <tbody>
          <tr v-for="c in shown" :key="c.id">
            <td><RouterLink :to="`/customers/${c.id}`">{{ c.fullName }}</RouterLink></td>
            <td>{{ c.phone ?? '—' }}</td>
            <td>{{ c.email ?? '—' }}</td>
            <td><span class="tag">{{ c.type }}</span></td>
            <td v-if="seesOthers">{{ org.personName(c.ownerUserId ?? null) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal v-if="adding" title="Add customer" @close="adding = false">
      <form class="form grid-2" @submit.prevent="add">
        <label>Name <input v-model="form.fullName" required /></label>
        <label>Phone <input v-model="form.phone" type="tel" placeholder="0911 234 567" /></label>
        <label>Email <input v-model="form.email" type="email" /></label>
        <label>Type <select v-model="form.type"><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>
        <label class="span-2">Notes <textarea v-model="form.notes" rows="2" /></label>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2"><button class="btn btn-primary">Add</button></div>
      </form>
    </AppModal>
  </div>
</template>

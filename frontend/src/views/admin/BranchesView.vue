<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Branch } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const auth = useAuthStore();
const org = useOrgStore();
const error = ref('');
const editing = ref<string | null | undefined>(undefined); // undefined: closed, null: new
const form = reactive({ name: '', code: '', city: '', address: '', phone: '', managerUserId: '' });

onMounted(() => org.load().catch((e) => (error.value = errorText(e))));

function open(branch?: Branch) {
  Object.assign(form, {
    name: branch?.name ?? '', code: branch?.code ?? '', city: branch?.city ?? '', address: branch?.address ?? '',
    phone: branch?.phone ?? '', managerUserId: branch?.managerUserId ?? '',
  });
  editing.value = branch?.id ?? null;
  error.value = '';
}

async function save() {
  const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]));
  try {
    if (editing.value) await api.patch(`/branches/${editing.value}`, body);
    else await api.post('/branches', body);
    editing.value = undefined;
    await org.load();
  } catch (e) {
    error.value = errorText(e);
  }
}

async function setActive(branch: Branch, isActive: boolean) {
  try {
    await api.patch(`/branches/${branch.id}`, { isActive });
    await org.load();
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Branches</h2>
      <button v-if="auth.can('branches.manage')" class="btn btn-primary" @click="open()">New branch</button>
    </div>
    <p v-if="error && editing === undefined" class="error">{{ error }}</p>
    <div class="card flush">
      <p v-if="!org.branches.length" class="muted">No branches yet.</p>
      <table v-else>
        <thead><tr><th>Branch</th><th>City</th><th>Manager</th><th>Staff</th><th></th></tr></thead>
        <tbody>
          <tr v-for="b in org.branches" :key="b.id" :class="{ inactive: !b.isActive }">
            <td><strong>{{ b.name }}</strong> <span class="muted">{{ b.code }}</span></td>
            <td>{{ b.city ?? '—' }}</td>
            <td>{{ org.personName(b.managerUserId) }}</td>
            <td>{{ b.userCount ?? 0 }}</td>
            <td class="nowrap">
              <template v-if="auth.can('branches.manage')">
                <button class="btn-link" @click="open(b)">Edit</button>
                <button v-if="b.isActive" class="btn-link danger" @click="setActive(b, false)">Close</button>
                <button v-else class="btn-link" @click="setActive(b, true)">Reopen</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal v-if="editing !== undefined" :title="editing ? 'Edit branch' : 'New branch'" @close="editing = undefined">
      <form class="form grid-2" @submit.prevent="save">
        <label>Name <input v-model="form.name" required /></label>
        <label>Code <input v-model="form.code" placeholder="BOLE" required /></label>
        <label>City <input v-model="form.city" /></label>
        <label>Phone <input v-model="form.phone" /></label>
        <label class="span-2">Address <input v-model="form.address" /></label>
        <label class="span-2">
          Manager
          <select v-model="form.managerUserId">
            <option value="">None</option>
            <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
          </select>
        </label>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
      </form>
    </AppModal>
  </div>
</template>

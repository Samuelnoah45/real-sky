<script setup lang="ts">
import { Building2, Plus } from 'lucide-vue-next';
import { onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { SiteDetail, SiteKind } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank } from '@/lib/format';
import { BUILD_STATUSES, SITE_KINDS } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import { useSitesStore } from '@/stores/sites';

const auth = useAuthStore();
const store = useSitesStore();
const router = useRouter();
const loading = ref(true);
const error = ref('');
onMounted(() => store.load().catch((e) => (error.value = errorText(e))).finally(() => (loading.value = false)));

const adding = ref(false);
const form = reactive({ kind: 'building' as SiteKind, name: '', code: '', status: 'planning', city: 'Addis Ababa', subCity: '', address: '', floorsAbove: 5, basements: 1 });
async function add() {
  error.value = '';
  const { floorsAbove, basements, ...fields } = form;
  try {
    const site = await api.post<SiteDetail>('/sites', { ...dropBlank(fields), ...(form.kind === 'building' ? { floorsAbove, basements } : {}) });
    router.push(`/sites/${site.id}`);
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Sites</h2>
        <p class="muted">Where you build and sell.</p>
      </div>
      <button v-if="auth.can('sites.manage')" class="btn btn-primary" @click="adding = true"><Plus class="icon" /> Add site</button>
    </div>
    <p v-if="error && !adding" class="error">{{ error }}</p>
    <p v-if="loading" class="muted">Loading…</p>
    <div v-else-if="!store.sites.length" class="card flush">
      <div class="empty">
        <Building2 class="icon" />
        <strong>No sites yet</strong>
        <span>A site is one apartment building or a whole compound.</span>
      </div>
    </div>
    <div v-else class="stats">
      <RouterLink v-for="s in store.sites" :key="s.id" :to="`/sites/${s.id}`" class="card stat">
        <div class="stat-top">
          <span class="cell-title">{{ s.name }}</span>
          <span v-if="!s.isActive" class="badge">Not selling</span>
          <span v-else-if="s.mine" class="badge badge-active">You sell here</span>
        </div>
        <div class="muted small">{{ SITE_KINDS[s.kind] }} · {{ BUILD_STATUSES[s.status] }}<template v-if="s.subCity"> · {{ s.subCity }}</template></div>
        <div class="stat-value">{{ s.units.available.toLocaleString() }}</div>
        <div class="stat-note">homes available</div>
        <div class="muted small">{{ s.units.reserved }} reserved · {{ s.units.sold }} sold · {{ s.memberCount }} {{ s.memberCount === 1 ? 'salesperson' : 'salespeople' }}<template v-if="s.kind === 'compound'"> · {{ s.buildingCount }} {{ s.buildingCount === 1 ? 'block' : 'blocks' }}</template></div>
      </RouterLink>
    </div>

    <AppModal v-if="adding" title="Add site" @close="adding = false">
      <form class="form grid-2" @submit.prevent="add">
        <div class="chips span-2">
          <button v-for="(label, kind) in SITE_KINDS" :key="kind" type="button" class="chip" :class="{ active: form.kind === kind }" @click="form.kind = kind">{{ label }}</button>
        </div>
        <p class="muted small span-2">{{ form.kind === 'building' ? 'One building with apartments, and maybe shops.' : 'Several blocks, villas or both, with shared areas. You add those next.' }}</p>
        <label>Name <input v-model="form.name" required maxlength="120" /></label>
        <label>Short code <input v-model="form.code" required maxlength="12" placeholder="AYAT" /></label>
        <template v-if="form.kind === 'building'">
          <label>Floors above ground (15 for G+15) <input v-model.number="form.floorsAbove" type="number" min="0" max="100" required /></label>
          <label>Basements <input v-model.number="form.basements" type="number" min="0" max="10" required /></label>
        </template>
        <label>City <input v-model="form.city" /></label>
        <label>Sub-city <input v-model="form.subCity" placeholder="Bole" /></label>
        <label>Address <input v-model="form.address" /></label>
        <label>Building work <select v-model="form.status"><option v-for="(label, status) in BUILD_STATUSES" :key="status" :value="status">{{ label }}</option></select></label>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2"><button class="btn btn-primary">Add</button></div>
      </form>
    </AppModal>
  </div>
</template>

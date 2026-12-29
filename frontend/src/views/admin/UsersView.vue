<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Page, User, UserStatus } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import CopyLink from '@/components/CopyLink.vue';
import PageNav from '@/components/PageNav.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const auth = useAuthStore();
const org = useOrgStore();

const STATUSES: { value: string; label: string }[] = [
  { value: 'active,invited,suspended', label: 'Current' },
  { value: 'active', label: 'Active' },
  { value: 'invited', label: 'Invited' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
];

const filters = reactive({ q: '', status: 'active,invited,suspended', roleId: '', branchId: '', teamId: '', sort: 'fullName', page: 1 });
const result = ref<Page<User> | null>(null);
const summary = ref<Record<UserStatus, number> | null>(null);
const loading = ref(false);
const error = ref('');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    [result.value, summary.value] = await Promise.all([
      api.get<Page<User>>(`/users${query({ ...filters, pageSize: 25 })}`),
      api.get<Record<UserStatus, number>>('/users/summary'),
    ]);
  } catch (e) {
    error.value = errorText(e);
  } finally {
    loading.value = false;
  }
}

let typing: ReturnType<typeof setTimeout>;
watch(() => filters.q, () => {
  clearTimeout(typing);
  typing = setTimeout(() => ((filters.page = 1), load()), 300);
});
watch(() => [filters.status, filters.roleId, filters.branchId, filters.teamId, filters.sort], () => ((filters.page = 1), load()));

onMounted(async () => {
  await Promise.all([org.load(), load()]);
});

function count(status: string) {
  if (!summary.value) return '';
  return status.split(',').reduce((n, s) => n + (summary.value![s as UserStatus] ?? 0), 0);
}

// ---------- invite ----------
const inviting = ref(false);
const invite = reactive({ fullName: '', email: '', roleId: '', branchId: '', teamId: '', managerId: '', jobTitle: '', phone: '' });
const inviteError = ref('');
const inviteLink = ref<{ url: string; expiresAt: string; name: string } | null>(null);
const assignableRoles = computed(() => org.roles.filter((r) => r.assignable));
const teamsInBranch = computed(() => org.teams.filter((t) => !invite.branchId || t.branchId === invite.branchId));

function openInvite() {
  Object.assign(invite, { fullName: '', email: '', roleId: assignableRoles.value.find((r) => r.key === 'sales_agent')?.id ?? '', branchId: '', teamId: '', managerId: '', jobTitle: '', phone: '' });
  if (auth.me?.teamId && auth.scopeOf('users.invite') === 'team') invite.teamId = auth.me.teamId;
  inviteError.value = '';
  inviteLink.value = null;
  inviting.value = true;
}

async function sendInvite() {
  inviteError.value = '';
  try {
    const body = Object.fromEntries(Object.entries(invite).filter(([, v]) => v !== ''));
    const res = await api.post<{ user: User; inviteUrl: string; expiresAt: string }>('/users/invite', body);
    inviteLink.value = { url: res.inviteUrl, expiresAt: res.expiresAt, name: res.user.fullName };
    load();
  } catch (e) {
    inviteError.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Users</h2>
      <button v-if="auth.can('users.invite')" class="btn btn-primary" @click="openInvite">Invite someone</button>
    </div>

    <div class="chips">
      <button
        v-for="s in STATUSES"
        :key="s.value"
        class="chip"
        :class="{ active: filters.status === s.value }"
        @click="filters.status = s.value"
      >
        {{ s.label }} <span class="muted">{{ count(s.value) }}</span>
      </button>
    </div>

    <div class="toolbar">
      <input v-model="filters.q" type="search" placeholder="Search name, email, phone or employee code" />
      <select v-if="org.roles.length" v-model="filters.roleId">
        <option value="">All roles</option>
        <option v-for="r in org.roles" :key="r.id" :value="r.id">{{ r.name }}</option>
      </select>
      <select v-if="org.branches.length" v-model="filters.branchId">
        <option value="">All branches</option>
        <option v-for="b in org.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
      <select v-if="org.teams.length" v-model="filters.teamId">
        <option value="">All teams</option>
        <option v-for="t in org.teams" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
      <select v-model="filters.sort">
        <option value="fullName">Name A to Z</option>
        <option value="-createdAt">Newest first</option>
        <option value="-lastLoginAt">Last signed in</option>
      </select>
    </div>

    <div class="card flush">
      <p v-if="error" class="error">{{ error }}</p>
      <p v-else-if="loading && !result" class="muted">Loading…</p>
      <p v-else-if="!result?.data.length" class="muted">No one matches these filters.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Branch and team</th>
            <th>Status</th>
            <th>Last signed in</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in result.data" :key="u.id">
            <td>
              <RouterLink :to="`/users/${u.id}`">{{ u.fullName }}</RouterLink>
              <div class="muted small">{{ u.email }}</div>
            </td>
            <td>{{ u.role?.name }}</td>
            <td>
              {{ u.branch?.name ?? '—' }}
              <div v-if="u.team" class="muted small">{{ u.team.name }}</div>
            </td>
            <td><StatusBadge :status="u.status" :locked="!!u.lockedUntil" /></td>
            <td>{{ u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never' }}</td>
          </tr>
        </tbody>
      </table>
      <PageNav v-if="result" v-bind="result.meta" @go="(p) => ((filters.page = p), load())" />
    </div>

    <AppModal v-if="inviting" title="Invite someone" @close="inviting = false">
      <CopyLink
        v-if="inviteLink"
        :label="`Send this link to ${inviteLink.name} so they can set a password and join.`"
        :url="inviteLink.url"
        :expires-at="inviteLink.expiresAt"
      />
      <form v-else class="form grid-2" @submit.prevent="sendInvite">
        <label>Full name <input v-model="invite.fullName" required /></label>
        <label>Email <input v-model="invite.email" type="email" required /></label>
        <label>Phone <input v-model="invite.phone" type="tel" /></label>
        <label>Job title <input v-model="invite.jobTitle" /></label>
        <label>
          Role
          <select v-model="invite.roleId" required>
            <option v-for="r in assignableRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </label>
        <label>
          Branch
          <select v-model="invite.branchId">
            <option value="">None</option>
            <option v-for="b in org.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </label>
        <label>
          Team
          <select v-model="invite.teamId">
            <option value="">None</option>
            <option v-for="t in teamsInBranch" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </label>
        <label>
          Reports to
          <select v-model="invite.managerId">
            <option value="">No one</option>
            <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
          </select>
        </label>
        <p v-if="inviteError" class="error span-2">{{ inviteError }}</p>
        <div class="span-2 actions">
          <button class="btn btn-primary">Create invitation</button>
        </div>
      </form>
    </AppModal>
  </div>
</template>

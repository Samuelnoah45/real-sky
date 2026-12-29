<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Team, User } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const auth = useAuthStore();
const org = useOrgStore();
const error = ref('');
const editing = ref<string | null | undefined>(undefined);
const form = reactive({ name: '', branchId: '', description: '', leaderUserId: '', monthlyTargetAmount: '' });
const membersOf = ref<Team | null>(null);
const members = ref<User[]>([]);

onMounted(() => org.load().catch((e) => (error.value = errorText(e))));

function open(team?: Team) {
  Object.assign(form, {
    name: team?.name ?? '', branchId: team?.branchId ?? auth.me?.branchId ?? '', description: team?.description ?? '',
    leaderUserId: team?.leaderUserId ?? '', monthlyTargetAmount: team?.monthlyTargetAmount ?? '',
  });
  editing.value = team?.id ?? null;
  error.value = '';
}

async function save() {
  const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]));
  try {
    if (editing.value) await api.patch(`/teams/${editing.value}`, body);
    else await api.post('/teams', body);
    editing.value = undefined;
    await org.load();
  } catch (e) {
    error.value = errorText(e);
  }
}

async function showMembers(team: Team) {
  membersOf.value = team;
  try {
    members.value = await api.get<User[]>(`/teams/${team.id}/members`);
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Sales teams</h2>
      <button v-if="auth.can('teams.manage', 'branch')" class="btn btn-primary" @click="open()">New team</button>
    </div>
    <p v-if="error && editing === undefined" class="error">{{ error }}</p>
    <div class="card flush">
      <p v-if="!org.teams.length" class="muted">No teams you can see yet.</p>
      <table v-else>
        <thead><tr><th>Team</th><th>Branch</th><th>Leader</th><th>Members</th><th>Monthly target</th><th></th></tr></thead>
        <tbody>
          <tr v-for="t in org.teams" :key="t.id" :class="{ inactive: !t.isActive }">
            <td><strong>{{ t.name }}</strong><div class="muted small">{{ t.description }}</div></td>
            <td>{{ org.branchName(t.branchId) }}</td>
            <td>{{ t.leaderName ?? '—' }}</td>
            <td><button class="btn-link" @click="showMembers(t)">{{ t.memberCount ?? 0 }}</button></td>
            <td>{{ t.monthlyTargetAmount ? Number(t.monthlyTargetAmount).toLocaleString() + ' ETB' : '—' }}</td>
            <td><button v-if="auth.can('teams.manage')" class="btn-link" @click="open(t)">Edit</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal v-if="editing !== undefined" :title="editing ? 'Edit team' : 'New team'" @close="editing = undefined">
      <form class="form grid-2" @submit.prevent="save">
        <label>Name <input v-model="form.name" required /></label>
        <label>
          Branch
          <select v-model="form.branchId" required>
            <option v-for="b in org.branches.filter((b) => b.isActive)" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </label>
        <label>
          Leader
          <select v-model="form.leaderUserId">
            <option value="">None</option>
            <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
          </select>
        </label>
        <label>Monthly target (ETB) <input v-model="form.monthlyTargetAmount" inputmode="decimal" /></label>
        <label class="span-2">Description <input v-model="form.description" /></label>
        <p class="muted small span-2">The leader manages the team with their role's Team permissions, even if they aren't a member.</p>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
      </form>
    </AppModal>

    <AppModal v-if="membersOf" :title="`${membersOf.name} members`" @close="membersOf = null">
      <p v-if="!members.length" class="muted">No members yet. Add people to the team from their user page.</p>
      <table v-else>
        <tbody>
          <tr v-for="m in members" :key="m.id">
            <td><RouterLink :to="`/users/${m.id}`">{{ m.fullName }}</RouterLink></td>
            <td>{{ m.role?.name }}</td>
            <td><StatusBadge :status="m.status" /></td>
          </tr>
        </tbody>
      </table>
    </AppModal>
  </div>
</template>

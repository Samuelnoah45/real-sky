<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { ActivityEntry, Page, Session, UserDetail } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import CopyLink from '@/components/CopyLink.vue';
import PageNav from '@/components/PageNav.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const org = useOrgStore();
const router = useRouter();

type Tab = 'profile' | 'access' | 'records' | 'activity';
const tab = ref<Tab>('profile');
const user = ref<UserDetail | null>(null);
const error = ref('');
const notice = ref('');
const link = ref<{ label: string; url: string; expiresAt: string } | null>(null);
const isSelf = computed(() => auth.me?.id === props.id);

async function load() {
  error.value = '';
  try {
    user.value = await api.get<UserDetail>(`/users/${props.id}`);
    fillForm();
  } catch (e) {
    error.value = errorText(e);
  }
}

onMounted(async () => {
  await Promise.all([org.load(), load()]);
});

// Runs an action, shows its error or a short confirmation, then reloads the user.
async function run(action: () => Promise<unknown>, done?: string) {
  error.value = '';
  notice.value = '';
  try {
    await action();
    if (done) notice.value = done;
    await load();
    return true;
  } catch (e) {
    error.value = errorText(e);
    return false;
  }
}

// ---------- profile and placement ----------
const form = reactive({
  fullName: '', phone: '', jobTitle: '', employeeCode: '', hiredOn: '',
  branchId: '', teamId: '', managerId: '',
  commissionRate: '', monthlyTargetAmount: '', monthlyTargetUnits: '',
  language: 'en', calendar: 'gregorian',
});

function fillForm() {
  const u = user.value!;
  Object.assign(form, {
    fullName: u.fullName, phone: u.phone ?? '', jobTitle: u.jobTitle ?? '', employeeCode: u.employeeCode ?? '', hiredOn: u.hiredOn ?? '',
    branchId: u.branchId ?? '', teamId: u.teamId ?? '', managerId: u.managerId ?? '',
    commissionRate: u.commissionRate ?? '', monthlyTargetAmount: u.monthlyTargetAmount ?? '',
    monthlyTargetUnits: u.monthlyTargetUnits?.toString() ?? '', language: u.language, calendar: u.calendar,
  });
}

const teamsInBranch = computed(() => org.teams.filter((t) => !form.branchId || t.branchId === form.branchId));
const managers = computed(() => org.people.filter((p) => p.id !== props.id));
const canEdit = computed(() => auth.can('users.update') && !isSelf.value);

function saveProfile() {
  const blank = (v: string) => (v === '' ? null : v);
  return run(
    () =>
      api.patch(`/users/${props.id}`, {
        fullName: form.fullName,
        phone: blank(form.phone),
        jobTitle: blank(form.jobTitle),
        employeeCode: blank(form.employeeCode),
        hiredOn: blank(form.hiredOn),
        branchId: blank(form.branchId),
        teamId: blank(form.teamId),
        managerId: blank(form.managerId),
        commissionRate: blank(form.commissionRate),
        monthlyTargetAmount: blank(form.monthlyTargetAmount),
        monthlyTargetUnits: form.monthlyTargetUnits === '' ? null : Number(form.monthlyTargetUnits),
        language: form.language,
        calendar: form.calendar,
      }),
    'Saved.',
  );
}

// ---------- access ----------
const roleId = ref('');
const assignableRoles = computed(() => org.roles.filter((r) => r.assignable));

function changeRole() {
  return run(() => api.patch(`/users/${props.id}/role`, { roleId: roleId.value }), 'Role changed. Their new permissions apply on their next request.');
}

const statusDialog = ref<'suspend' | 'deactivate' | null>(null);
const statusForm = reactive({ reason: '', transferToUserId: '' });

function openStatus(kind: 'suspend' | 'deactivate') {
  Object.assign(statusForm, { reason: '', transferToUserId: '' });
  statusDialog.value = kind;
}

async function confirmStatus() {
  const kind = statusDialog.value!;
  const body = kind === 'deactivate'
    ? { reason: statusForm.reason || undefined, transferToUserId: statusForm.transferToUserId || undefined }
    : { reason: statusForm.reason || undefined };
  const ok = await run(() => api.post(`/users/${props.id}/${kind}`, body), kind === 'suspend' ? 'Suspended and signed out.' : 'Deactivated and signed out.');
  if (ok) statusDialog.value = null;
}

async function resetLink() {
  await run(async () => {
    const res = await api.post<{ resetUrl: string; expiresAt: string }>(`/users/${props.id}/password-reset`);
    link.value = { label: `Send this password reset link to ${user.value?.fullName}.`, url: res.resetUrl, expiresAt: res.expiresAt };
  });
}

async function resendInvite() {
  await run(async () => {
    const res = await api.post<{ inviteUrl: string; expiresAt: string }>(`/users/${props.id}/invitation`);
    link.value = { label: `New invitation link for ${user.value?.fullName}. The old one no longer works.`, url: res.inviteUrl, expiresAt: res.expiresAt };
  });
}

async function cancelInvite() {
  if (!confirm(`Cancel the invitation for ${user.value?.email}? This removes them from the list.`)) return;
  try {
    await api.delete(`/users/${props.id}/invitation`);
    router.push('/users');
  } catch (e) {
    error.value = errorText(e);
  }
}

const sessions = ref<Session[] | null>(null);
async function loadSessions() {
  try {
    sessions.value = await api.get<Session[]>(`/users/${props.id}/sessions`);
  } catch (e) {
    error.value = errorText(e);
  }
}
async function endSession(sessionId?: string) {
  await run(() => api.delete(`/users/${props.id}/sessions${sessionId ? `/${sessionId}` : ''}`), sessionId ? 'Signed out that device.' : 'Signed out everywhere.');
  await loadSessions();
}

// ---------- records ----------
const transfer = reactive({ toUserId: '', customers: true, leads: true, properties: true });
async function doTransfer() {
  await run(async () => {
    const t = await api.post<Record<string, number>>(`/users/${props.id}/transfer`, transfer);
    notice.value = `Moved ${t.customers ?? 0} customers, ${t.leads ?? 0} open leads, ${t.followUps ?? 0} follow-ups, ${t.visits ?? 0} booked visits and ${t.properties ?? 0} properties.`;
  });
}

// ---------- activity ----------
const activity = ref<Page<ActivityEntry> | null>(null);
async function loadActivity(page = 1) {
  try {
    activity.value = await api.get<Page<ActivityEntry>>(`/users/${props.id}/activity?page=${page}`);
  } catch (e) {
    error.value = errorText(e);
  }
}

function open(next: Tab) {
  tab.value = next;
  notice.value = '';
  if (next === 'access') {
    roleId.value = user.value?.roleId ?? '';
    if (auth.can('users.manage_sessions')) loadSessions();
  }
  if (next === 'activity' && auth.can('activity.read')) loadActivity();
}
</script>

<template>
  <div>
    <p><RouterLink to="/users">← All users</RouterLink></p>
    <p v-if="error" class="error">{{ error }}</p>
    <template v-if="user">
      <div class="page-header">
        <div>
          <h2>{{ user.fullName }}</h2>
          <p class="muted">
            {{ user.role?.name }} · {{ user.email }}
            <StatusBadge :status="user.status" :locked="!!user.lockedUntil" />
          </p>
          <p v-if="user.sites.length" class="muted small">Sells at {{ user.sites.map((s) => s.name).join(', ') }}</p>
          <p v-if="user.statusReason" class="muted small">Reason: {{ user.statusReason }}</p>
        </div>
      </div>

      <div class="stats">
        <div class="card"><div class="muted">Customers</div><div class="stat-value">{{ user.owned.customers }}</div></div>
        <div class="card"><div class="muted">Open leads</div><div class="stat-value">{{ user.owned.leads }}</div></div>
        <div class="card"><div class="muted">Properties</div><div class="stat-value">{{ user.owned.properties }}</div></div>
        <div class="card"><div class="muted">Direct reports</div><div class="stat-value">{{ user.directReports }}</div></div>
      </div>

      <div class="tabs">
        <button :class="{ active: tab === 'profile' }" @click="open('profile')">Profile and targets</button>
        <button :class="{ active: tab === 'access' }" @click="open('access')">Access</button>
        <button :class="{ active: tab === 'records' }" @click="open('records')">Records</button>
        <button v-if="auth.can('activity.read')" :class="{ active: tab === 'activity' }" @click="open('activity')">Activity</button>
      </div>

      <p v-if="notice" class="success">{{ notice }}</p>
      <CopyLink v-if="link" :label="link.label" :url="link.url" :expires-at="link.expiresAt" />

      <!-- Profile and targets -->
      <form v-if="tab === 'profile'" class="card form grid-2" @submit.prevent="saveProfile">
        <label>Full name <input v-model="form.fullName" :disabled="!canEdit" required /></label>
        <label>Phone <input v-model="form.phone" :disabled="!canEdit" /></label>
        <label>Job title <input v-model="form.jobTitle" :disabled="!canEdit" /></label>
        <label>Employee code <input v-model="form.employeeCode" :disabled="!canEdit" /></label>
        <label>Hired on <input v-model="form.hiredOn" type="date" :disabled="!canEdit" /></label>
        <label>
          Reports to
          <select v-model="form.managerId" :disabled="!canEdit">
            <option value="">No one</option>
            <option v-for="p in managers" :key="p.id" :value="p.id">{{ p.fullName }}</option>
          </select>
        </label>
        <label>
          Branch
          <select v-model="form.branchId" :disabled="!canEdit">
            <option value="">None</option>
            <option v-for="b in org.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </label>
        <label>
          Team
          <select v-model="form.teamId" :disabled="!canEdit">
            <option value="">None</option>
            <option v-for="t in teamsInBranch" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </label>
        <label>Commission (% of sale price) <input v-model="form.commissionRate" inputmode="decimal" :disabled="!canEdit" /></label>
        <label>Monthly sales target (ETB) <input v-model="form.monthlyTargetAmount" inputmode="decimal" :disabled="!canEdit" /></label>
        <label>Monthly target (deals) <input v-model="form.monthlyTargetUnits" inputmode="numeric" :disabled="!canEdit" /></label>
        <label>
          Language
          <select v-model="form.language" :disabled="!canEdit">
            <option value="en">English</option>
            <option value="am">Amharic</option>
          </select>
        </label>
        <label>
          Calendar
          <select v-model="form.calendar" :disabled="!canEdit">
            <option value="gregorian">Gregorian</option>
            <option value="ethiopian">Ethiopian</option>
          </select>
        </label>
        <div class="span-2 actions">
          <p v-if="isSelf" class="muted">Edit your own details on your profile page.</p>
          <button v-if="canEdit" class="btn btn-primary">Save changes</button>
        </div>
      </form>

      <!-- Access -->
      <div v-if="tab === 'access'" class="stack">
        <div v-if="auth.can('users.assign_role') && !isSelf" class="card">
          <h3>Role</h3>
          <div class="row">
            <select v-model="roleId">
              <option v-for="r in assignableRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
            </select>
            <button class="btn" :disabled="roleId === user.roleId" @click="changeRole">Change role</button>
          </div>
          <p class="muted small">You can only give roles that fit inside your own permissions.</p>
        </div>

        <div class="card">
          <h3>Account</h3>
          <div class="row wrap">
            <template v-if="user.status === 'invited' && auth.can('users.invite')">
              <span class="muted">
                Invitation {{ user.invitation?.expired ? 'expired' : 'sent' }}
                <template v-if="user.invitation"> on {{ new Date(user.invitation.sentAt).toLocaleDateString() }}</template>.
              </span>
              <button class="btn" @click="resendInvite">New invitation link</button>
              <button class="btn btn-danger" @click="cancelInvite">Cancel invitation</button>
            </template>
            <template v-if="auth.can('users.suspend') && !isSelf">
              <button v-if="user.status === 'active'" class="btn" @click="openStatus('suspend')">Suspend</button>
              <button
                v-if="user.status === 'suspended' || user.status === 'deactivated'"
                class="btn"
                @click="run(() => api.post(`/users/${id}/reactivate`), 'Reactivated.')"
              >
                Reactivate
              </button>
              <button v-if="user.status !== 'deactivated'" class="btn btn-danger" @click="openStatus('deactivate')">Deactivate</button>
              <button v-if="user.lockedUntil" class="btn" @click="run(() => api.post(`/users/${id}/unlock`), 'Unlocked.')">
                Unlock sign-in
              </button>
            </template>
            <button
              v-if="auth.can('users.reset_password') && user.status === 'active' && !isSelf"
              class="btn"
              @click="resetLink"
            >
              Make a password reset link
            </button>
          </div>
        </div>

        <div v-if="auth.can('users.manage_sessions') && sessions" class="card">
          <div class="page-header">
            <h3>Signed-in devices ({{ sessions.length }})</h3>
            <button v-if="sessions.length && !isSelf" class="btn" @click="endSession()">Sign out everywhere</button>
          </div>
          <p v-if="!sessions.length" class="muted">Not signed in anywhere.</p>
          <table v-else>
            <thead><tr><th>Device</th><th>IP</th><th>Last used</th><th></th></tr></thead>
            <tbody>
              <tr v-for="s in sessions" :key="s.id">
                <td class="small">{{ s.userAgent ?? 'Unknown' }}</td>
                <td>{{ s.ip ?? '—' }}</td>
                <td>{{ new Date(s.lastUsedAt).toLocaleString() }}</td>
                <td><button v-if="!s.current" class="btn-link" @click="endSession(s.id)">Sign out</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Records -->
      <div v-if="tab === 'records'" class="card">
        <h3>Move their records to someone else</h3>
        <p class="muted">
          Useful when someone changes team, goes on leave or leaves. The records take the new owner's team and branch.
        </p>
        <form v-if="auth.can('users.transfer')" class="form" @submit.prevent="doTransfer">
          <label>
            New owner
            <select v-model="transfer.toUserId" required>
              <option value="" disabled>Pick someone</option>
              <option v-for="p in managers.filter((p) => p.status === 'active')" :key="p.id" :value="p.id">{{ p.fullName }}</option>
            </select>
          </label>
          <label class="check"><input v-model="transfer.customers" type="checkbox" /> Customers ({{ user.owned.customers }})</label>
          <label class="check"><input v-model="transfer.leads" type="checkbox" /> Open leads ({{ user.owned.leads }}), with {{ user.owned.followUps }} follow-ups, {{ user.owned.visits }} booked visits and {{ user.owned.sales }} running sales</label>
          <label class="check"><input v-model="transfer.properties" type="checkbox" /> Properties ({{ user.owned.properties }})</label>
          <div class="actions"><button class="btn btn-primary">Move records</button></div>
        </form>
        <p v-else class="muted">You don't have permission to move records.</p>
      </div>

      <!-- Activity -->
      <div v-if="tab === 'activity'" class="card">
        <p v-if="!activity?.data.length" class="muted">Nothing recorded yet.</p>
        <table v-else>
          <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
          <tbody>
            <tr v-for="a in activity.data" :key="a.id">
              <td class="nowrap">{{ new Date(a.createdAt).toLocaleString() }}</td>
              <td>{{ a.actorName ?? 'System' }}</td>
              <td>{{ a.summary }}</td>
            </tr>
          </tbody>
        </table>
        <PageNav v-if="activity" v-bind="activity.meta" @go="loadActivity" />
      </div>

      <AppModal v-if="statusDialog" :title="statusDialog === 'suspend' ? `Suspend ${user.fullName}?` : `Deactivate ${user.fullName}?`" @close="statusDialog = null">
        <form class="form" @submit.prevent="confirmStatus">
          <p class="muted">
            <template v-if="statusDialog === 'suspend'">They're signed out at once and can't sign in until someone reactivates them.</template>
            <template v-else>They're signed out at once and leave the active list. Their history stays.</template>
          </p>
          <label>Reason <input v-model="statusForm.reason" placeholder="For example: on leave until March" /></label>
          <label v-if="statusDialog === 'deactivate' && auth.can('users.transfer')">
            Move their records to
            <select v-model="statusForm.transferToUserId">
              <option value="">Keep them where they are</option>
              <option v-for="p in managers.filter((p) => p.status === 'active')" :key="p.id" :value="p.id">{{ p.fullName }}</option>
            </select>
          </label>
          <div class="actions">
            <button type="button" class="btn" @click="statusDialog = null">Cancel</button>
            <button class="btn btn-danger">{{ statusDialog === 'suspend' ? 'Suspend' : 'Deactivate' }}</button>
          </div>
        </form>
      </AppModal>
    </template>
  </div>
</template>

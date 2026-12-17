<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Session } from '@/api/types';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const me = auth.me!;
const profile = reactive({ fullName: me.fullName, phone: me.phone ?? '', language: me.language, calendar: me.calendar, timeZone: me.timeZone });
const passwords = reactive({ currentPassword: '', newPassword: '' });
const sessions = ref<Session[]>([]);
const notice = ref('');
const error = ref('');

async function act(fn: () => Promise<unknown>, done: string) {
  notice.value = '';
  error.value = '';
  try {
    await fn();
    notice.value = done;
  } catch (e) {
    error.value = errorText(e);
  }
}

const loadSessions = async () => (sessions.value = await api.get<Session[]>('/me/sessions'));
onMounted(loadSessions);

const saveProfile = () =>
  act(async () => {
    await api.patch('/me', { ...profile, phone: profile.phone || undefined });
    await auth.loadMe();
  }, 'Profile saved.');

const changePassword = () =>
  act(async () => {
    await api.post('/me/password', passwords);
    Object.assign(passwords, { currentPassword: '', newPassword: '' });
    await loadSessions();
  }, 'Password changed. Your other devices are signed out.');

const endSession = (id?: string) =>
  act(async () => {
    await api.delete(id ? `/me/sessions/${id}` : '/me/sessions');
    await loadSessions();
  }, id ? 'Signed out that device.' : 'Signed out your other devices.');
</script>

<template>
  <div class="stack">
    <div class="page-header">
      <div>
        <h2>Your profile</h2>
        <p class="muted">
          {{ me.role?.name }} at {{ me.company.name }}<span v-if="me.branch"> · {{ me.branch.name }}</span
          ><span v-if="me.team"> · {{ me.team.name }}</span>
        </p>
      </div>
    </div>
    <p v-if="notice" class="success">{{ notice }}</p>
    <p v-if="error" class="error">{{ error }}</p>

    <form class="card form grid-2" @submit.prevent="saveProfile">
      <h3 class="span-2">Details</h3>
      <label>Full name <input v-model="profile.fullName" required /></label>
      <label>Phone <input v-model="profile.phone" /></label>
      <label>
        Language
        <select v-model="profile.language">
          <option value="en">English</option>
          <option value="am">Amharic</option>
        </select>
      </label>
      <label>
        Calendar
        <select v-model="profile.calendar">
          <option value="gregorian">Gregorian</option>
          <option value="ethiopian">Ethiopian</option>
        </select>
      </label>
      <label>Time zone <input v-model="profile.timeZone" /></label>
      <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
    </form>

    <form class="card form" @submit.prevent="changePassword">
      <h3>Password</h3>
      <label>Current password <input v-model="passwords.currentPassword" type="password" autocomplete="current-password" required /></label>
      <label>
        New password <input v-model="passwords.newPassword" type="password" autocomplete="new-password" required />
        <small class="muted">At least 10 characters, with a letter and a number.</small>
      </label>
      <div class="actions"><button class="btn btn-primary">Change password</button></div>
    </form>

    <div class="card">
      <div class="page-header">
        <h3>Where you're signed in</h3>
        <button v-if="sessions.length > 1" class="btn" @click="endSession()">Sign out other devices</button>
      </div>
      <table>
        <thead><tr><th>Device</th><th>IP</th><th>Last used</th><th></th></tr></thead>
        <tbody>
          <tr v-for="s in sessions" :key="s.id">
            <td class="small">{{ s.userAgent ?? 'Unknown' }}</td>
            <td>{{ s.ip ?? '—' }}</td>
            <td>{{ new Date(s.lastUsedAt).toLocaleString() }}</td>
            <td>
              <span v-if="s.current" class="badge badge-active">this device</span>
              <button v-else class="btn-link" @click="endSession(s.id)">Sign out</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

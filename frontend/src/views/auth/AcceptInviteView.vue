<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorText } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import AuthCard from './AuthCard.vue';

interface Preview {
  email: string;
  fullName: string;
  company: string;
  role: string;
  branch: string | null;
  team: string | null;
  expiresAt: string;
}

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const token = String(route.query.token ?? '');
const preview = ref<Preview | null>(null);
const fullName = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

onMounted(async () => {
  try {
    preview.value = await api.get<Preview>(`/auth/invitation?token=${encodeURIComponent(token)}`);
    fullName.value = preview.value.fullName;
  } catch (e) {
    error.value = errorText(e);
  }
});

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await auth.acceptInvitation({ token, password: password.value, fullName: fullName.value });
    router.push('/');
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Join your team">
    <template v-if="preview">
      <p class="muted">
        {{ preview.company }} invited {{ preview.email }} as {{ preview.role }}<span v-if="preview.team">
          in {{ preview.team }}</span><span v-else-if="preview.branch"> at {{ preview.branch }}</span>.
      </p>
      <form class="form" @submit.prevent="submit">
        <label>Your full name <input v-model="fullName" required /></label>
        <label>
          Choose a password <input v-model="password" type="password" autocomplete="new-password" required />
          <small class="muted">At least 10 characters, with a letter and a number.</small>
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button class="btn btn-primary" :disabled="busy">Join</button>
      </form>
    </template>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else class="muted">Checking your invitation…</p>
  </AuthCard>
</template>

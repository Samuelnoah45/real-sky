<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { errorText } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import AuthCard from './AuthCard.vue';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await auth.login(email.value, password.value);
    router.push(typeof route.query.next === 'string' ? route.query.next : '/');
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Sign in">
    <form class="form" @submit.prevent="submit">
      <label>Email <input v-model="email" type="email" autocomplete="username" required /></label>
      <label>Password <input v-model="password" type="password" autocomplete="current-password" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary" :disabled="busy">Sign in</button>
    </form>
    <p class="links">
      <RouterLink to="/forgot-password">Forgot your password?</RouterLink>
      <RouterLink to="/register">Set up a new company</RouterLink>
    </p>
  </AuthCard>
</template>

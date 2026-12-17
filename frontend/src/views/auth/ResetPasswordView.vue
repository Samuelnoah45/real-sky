<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { api, errorText } from '@/api/client';
import AuthCard from './AuthCard.vue';

const route = useRoute();
const password = ref('');
const done = ref(false);
const error = ref('');

async function submit() {
  error.value = '';
  try {
    await api.post('/auth/password/reset', { token: String(route.query.token ?? ''), password: password.value });
    done.value = true;
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AuthCard title="Choose a new password">
    <p v-if="done">Your password is changed and your other devices are signed out. <RouterLink to="/login">Sign in</RouterLink></p>
    <form v-else class="form" @submit.prevent="submit">
      <label>
        New password <input v-model="password" type="password" autocomplete="new-password" required />
        <small class="muted">At least 10 characters, with a letter and a number.</small>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary">Save password</button>
    </form>
  </AuthCard>
</template>

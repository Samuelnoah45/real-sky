<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import AuthCard from './AuthCard.vue';

const email = ref('');
const sent = ref(false);
const devLink = ref<string | null>(null);
const error = ref('');

async function submit() {
  error.value = '';
  try {
    const res = await api.post<{ sent: boolean; devResetUrl?: string }>('/auth/password/forgot', { email: email.value });
    sent.value = true;
    devLink.value = res.devResetUrl ?? null;
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AuthCard title="Forgot your password?">
    <template v-if="sent">
      <p>If {{ email }} has an account, a reset link is on its way.</p>
      <p class="muted">
        Real Estate Sky can't send email yet, so for now an admin in your company can make a reset link for you from the Users page.
      </p>
      <p v-if="devLink" class="muted">Development link: <a :href="devLink">reset password</a></p>
    </template>
    <form v-else class="form" @submit.prevent="submit">
      <label>Email <input v-model="email" type="email" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary">Send reset link</button>
    </form>
    <p class="links"><RouterLink to="/login">Back to sign in</RouterLink></p>
  </AuthCard>
</template>

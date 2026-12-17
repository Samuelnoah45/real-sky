<script setup lang="ts">
import { reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { errorText } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import AuthCard from './AuthCard.vue';

const auth = useAuthStore();
const router = useRouter();
const form = reactive({ companyName: '', fullName: '', email: '', phone: '', password: '' });
const error = ref('');
const busy = ref(false);

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await auth.register({ ...form, phone: form.phone || undefined });
    router.push('/users');
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthCard title="Set up your company" subtitle="You become the owner and can invite your team next.">
    <form class="form" @submit.prevent="submit">
      <label>Company name <input v-model="form.companyName" required /></label>
      <label>Your full name <input v-model="form.fullName" required /></label>
      <label>Email <input v-model="form.email" type="email" autocomplete="username" required /></label>
      <label>Phone <input v-model="form.phone" type="tel" /></label>
      <label>
        Password <input v-model="form.password" type="password" autocomplete="new-password" required />
        <small class="muted">At least 10 characters, with a letter and a number.</small>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary" :disabled="busy">Create company</button>
    </form>
    <p class="links"><RouterLink to="/login">I already have an account</RouterLink></p>
  </AuthCard>
</template>

<script setup lang="ts">
import { ref } from 'vue';

// Shows a one-time link (invitation or password reset) for an admin to pass on,
// since Real Estate Sky doesn't send email or SMS yet.
const props = defineProps<{ label: string; url: string; expiresAt?: string }>();
const copied = ref(false);

async function copy() {
  await navigator.clipboard.writeText(props.url);
  copied.value = true;
}
</script>

<template>
  <div class="notice">
    <p>
      <strong>{{ label }}</strong>
      <span v-if="expiresAt" class="muted"> Works once, until {{ new Date(expiresAt).toLocaleString() }}.</span>
    </p>
    <div class="row">
      <input :value="url" readonly @focus="($event.target as HTMLInputElement).select()" />
      <button class="btn" type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
    </div>
  </div>
</template>

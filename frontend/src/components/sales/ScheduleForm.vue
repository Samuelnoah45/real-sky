<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { SaleDetail } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { exactMoney, santim } from '@/lib/format';
import { MILESTONES } from '@/lib/labels';

// Changes one buyer's schedule after signing. The price stays; the amounts have to add up to it.
const props = defineProps<{ sale: SaleDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const rows = ref(props.sale.installments.map((i) => ({ label: i.label, amount: i.amount as number | '', dueOn: i.dueOn ?? '', milestone: i.milestone ?? '' })));
const reason = ref('');
const error = ref('');
const left = computed(() => (santim(props.sale.finalPrice) - rows.value.reduce((n, r) => n + santim(Number(r.amount) || 0), 0)) / 100);
const add = () => rows.value.push({ label: '', amount: Math.max(0, left.value), dueOn: '', milestone: '' });

async function save() {
  error.value = '';
  try {
    await api.patch(`/sales/${props.sale.id}/schedule`, { reason: reason.value, installments: rows.value.map((r) => ({ label: r.label, amount: Number(r.amount), dueOn: r.dueOn || null, milestone: r.milestone || null })) });
    emit('saved');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AppModal title="Change the payment schedule" wide @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <div>
        <div v-for="(r, i) in rows" :key="i" class="plan-row schedule">
          <label>Payment <input v-model="r.label" required maxlength="120" /></label>
          <label>Amount (ETB) <input v-model="r.amount" type="number" min="0.01" step="0.01" required /></label>
          <label>Due on <input v-model="r.dueOn" type="date" :required="!r.milestone" /></label>
          <label>Or building stage <input v-model="r.milestone" list="milestones" maxlength="120" :required="!r.dueOn" /></label>
          <button type="button" class="icon-btn" :disabled="rows.length === 1" :aria-label="`Remove ${r.label || 'this payment'}`" title="Remove" @click="rows.splice(i, 1)"><Trash2 class="icon" /></button>
        </div>
        <datalist id="milestones"><option v-for="m in MILESTONES" :key="m" :value="m" /></datalist>
        <div class="plan-total">
          <p :class="left === 0 ? 'success' : 'error'" aria-live="polite">{{ left === 0 ? `Adds up to the price, ${exactMoney(props.sale.finalPrice)}` : left > 0 ? `${exactMoney(left)} still to place` : `${exactMoney(-left)} too much` }}</p>
          <button type="button" class="btn" @click="add"><Plus class="icon" /> Add a payment</button>
        </div>
      </div>
      <label>Why it changes <textarea v-model="reason" rows="2" required /></label>
      <p class="muted small">Money already paid is counted again, starting with the payment that is due first.</p>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary" :disabled="left !== 0">Save the schedule</button>
      </div>
    </form>
  </AppModal>
</template>

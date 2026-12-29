<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import type { PlanStage } from '@/api/types';
import { santim } from '@/lib/format';
import { MILESTONES, TRIGGERS } from '@/lib/labels';
import { monthly, newStage, totalPercent } from './plan';

// Builds the stages of a payment plan: what is due, how much of the price, and when.
const stages = defineModel<PlanStage[]>({ required: true });
const total = computed(() => totalPercent(stages.value));
const left = computed(() => (10_000 - santim(total.value)) / 100);
const months = ref(12);

const add = () => (stages.value = [...stages.value, newStage(Math.max(0, left.value))]);
const remove = (i: number) => (stages.value = stages.value.filter((_, n) => n !== i));
function split() {
  const last = Math.max(0, ...stages.value.filter((s) => s.trigger === 'after_signing' && s.unit === 'months').map((s) => Number(s.after) || 0));
  stages.value = [...stages.value, ...monthly(left.value, months.value, last + 1)];
}
</script>

<template>
  <div class="span-2">
    <div v-for="(s, i) in stages" :key="i" class="plan-row">
      <label>Payment <input v-model="s.label" required maxlength="120" :placeholder="i === 0 ? 'Down payment' : ''" /></label>
      <label>Percent <input v-model.number="s.percent" type="number" min="0.01" max="100" step="0.01" required /></label>
      <label>Due <select v-model="s.trigger"><option v-for="(label, trigger) in TRIGGERS" :key="trigger" :value="trigger">{{ label }}</option></select></label>
      <label v-if="s.trigger === 'after_signing'">
        How long after
        <span class="row">
          <input v-model.number="s.after" type="number" min="1" max="1200" required aria-label="How long after signing" />
          <select v-model="s.unit" aria-label="Days or months"><option value="months">months</option><option value="days">days</option></select>
        </span>
      </label>
      <label v-else-if="s.trigger === 'on_date'">Date <input v-model="s.date" type="date" required /></label>
      <label v-else-if="s.trigger === 'milestone'">
        Building stage
        <input v-model="s.milestone" list="milestones" required maxlength="120" placeholder="Roof finished" />
      </label>
      <span v-else />
      <button type="button" class="icon-btn" :disabled="stages.length === 1" :aria-label="`Remove ${s.label || 'this payment'}`" title="Remove" @click="remove(i)"><Trash2 class="icon" /></button>
    </div>
    <datalist id="milestones"><option v-for="m in MILESTONES" :key="m" :value="m" /></datalist>
    <div class="plan-total">
      <p :class="left === 0 ? 'success' : 'error'" aria-live="polite">
        {{ total }}% of the price{{ left > 0 ? `, ${left}% still to place` : left < 0 ? `, ${-left}% too much` : '' }}
      </p>
      <div class="row wrap">
        <template v-if="left > 0">
          <label class="inline">Split the rest over <input v-model.number="months" type="number" min="1" max="100" aria-label="Number of months" /> months</label>
          <button type="button" class="btn" :disabled="!(months >= 1 && months <= 100)" @click="split">Split</button>
        </template>
        <button type="button" class="btn" @click="add"><Plus class="icon" /> Add a payment</button>
      </div>
    </div>
  </div>
</template>

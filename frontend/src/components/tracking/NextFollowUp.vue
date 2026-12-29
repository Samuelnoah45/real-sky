<script setup lang="ts">
import { FOLLOW_UP_TYPES } from '@/lib/labels';
import { laterDay } from '@/lib/format';
import type { FollowUpType } from '@/api/types';

// "Then what?" at the end of a form, so every contact ends with a next step.
export interface NextForm {
  on: boolean;
  type: FollowUpType;
  dueAt: string;
  title: string;
}
const next = defineModel<NextForm>({ required: true });
const QUICK = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'Next week', days: 7 },
];
</script>

<template>
  <fieldset class="next span-2">
    <label class="check"><input v-model="next.on" type="checkbox" /> Plan the next follow-up</label>
    <template v-if="next.on">
      <div class="chips">
        <button v-for="q in QUICK" :key="q.days" type="button" class="chip" :class="{ active: next.dueAt === laterDay(q.days, 9) }" @click="next.dueAt = laterDay(q.days, 9)">{{ q.label }}</button>
      </div>
      <div class="grid-2">
        <label>
          What
          <select v-model="next.type">
            <option v-for="(label, type) in FOLLOW_UP_TYPES" :key="type" :value="type">{{ label }}</option>
          </select>
        </label>
        <label>When <input v-model="next.dueAt" type="datetime-local" required /></label>
        <label class="span-2">Details <input v-model="next.title" placeholder="Optional, for example: send the payment plan" /></label>
      </div>
    </template>
  </fieldset>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { api, errorText, query } from '@/api/client';
import type { HistoryItem, LeadSource, LeadStage, LostReason, Page, VisitKind } from '@/api/types';
import { dateTime, day, money } from '@/lib/format';
import { CONTACT_TYPES, INTEREST, LOST_REASONS, OUTCOMES, SOURCES, STAGES, VISIT_KINDS } from '@/lib/labels';

// The story of a customer or lead, newest first. `version` reloads it after a change.
const props = defineProps<{ path: string; version: number }>();
const items = ref<HistoryItem[]>([]);
const total = ref(0);
const error = ref('');

async function load(page = 1) {
  try {
    const res = await api.get<Page<HistoryItem>>(`${props.path}${query({ page, pageSize: 25 })}`);
    items.value = page === 1 ? res.data : [...items.value, ...res.data];
    total.value = res.meta.total;
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(() => [props.path, props.version], () => load(), { immediate: true });

function headline(h: HistoryItem): string {
  const m = h.meta ?? {};
  const at = m.scheduledAt ? ` for ${dateTime(String(m.scheduledAt))}` : '';
  switch (h.type) {
    case 'lead_created':
      return `Lead added (${SOURCES[m.source as LeadSource]?.toLowerCase()}), with ${m.ownerName}`;
    case 'stage_change':
      return `${STAGES[m.from as LeadStage]} → ${STAGES[m.to as LeadStage]}${m.lostReason ? `: ${LOST_REASONS[m.lostReason as LostReason].toLowerCase()}` : ''}`;
    case 'assigned':
      return `Handed from ${m.from ?? 'no one'} to ${m.to}`;
    case 'follow_up':
      return { planned: `Follow-up planned for ${dateTime(String(m.dueAt))}`, done: `Follow-up done: ${m.title}`, cancelled: `Follow-up cancelled: ${m.title}` }[String(m.event)] ?? 'Follow-up';
    case 'visit':
      return {
        booked: `Visit booked${at}, ${VISIT_KINDS[m.kind as VisitKind]?.toLowerCase()}`,
        moved: `Visit moved from ${dateTime(String(m.from))} to ${dateTime(String(m.scheduledAt))}`,
        completed: `Visited${m.interest ? `, interest ${m.interest}/5 (${INTEREST[Number(m.interest)].toLowerCase()})` : ''}`,
        no_show: "Didn't come to the visit",
        cancelled: 'Visit cancelled',
      }[String(m.event)] ?? 'Visit';
    case 'reservation':
      return m.event === 'expired' ? 'The reservation ran out, and the home is free again' : `Reservation extended${m.expiresAt ? ` until ${day(String(m.expiresAt))}` : ', with no end date'}`;
    case 'sale':
      return { signed: `Contract signed for ${m.unit}: ${money(Number(m.amount))}, ${m.plan}`, schedule_changed: 'Payment schedule changed', cancelled: `Sale of ${m.unit} cancelled` }[String(m.event)] ?? 'Sale';
    case 'payment': {
      const amount = money(Number(m.amount));
      return {
        uploaded: `Receipt uploaded for ${amount}`,
        sent_again: `Receipt for ${amount} corrected and sent to finance again`,
        confirmed: `Finance confirmed ${amount}`,
        sent_back: `Finance sent back the receipt for ${amount}`,
        reversed: `The payment of ${amount} was undone`,
      }[String(m.event)] ?? 'Payment';
    }
    default:
      return `${CONTACT_TYPES[h.type]}${h.direction === 'inbound' ? ' from the customer' : ''}`;
  }
}
// Finished follow-ups without a result repeat their title, so it isn't shown twice.
const text = (h: HistoryItem) => (h.body && h.body !== h.meta?.title ? h.body : '');
</script>

<template>
  <p v-if="error" class="error">{{ error }}</p>
  <p v-else-if="!items.length" class="muted">Nothing recorded yet.</p>
  <ol class="history">
    <li v-for="h in items" :key="h.id" :class="`h-${h.type}`">
      <div><strong>{{ headline(h) }}</strong><span v-if="h.outcome" class="muted"> · {{ OUTCOMES[h.outcome] }}</span></div>
      <p v-if="text(h)">{{ text(h) }}</p>
      <div class="muted small">{{ dateTime(h.occurredAt) }} · {{ h.userName ?? 'Real Estate Sky' }}</div>
    </li>
  </ol>
  <button v-if="items.length < total" class="btn" @click="load(Math.floor(items.length / 25) + 1)">Show older</button>
</template>

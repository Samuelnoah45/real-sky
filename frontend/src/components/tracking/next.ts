import { fromInput, laterDay } from '@/lib/format';
import type { NextForm } from './NextFollowUp.vue';

export const newNext = (on: boolean): NextForm => ({ on, type: 'call', dueAt: laterDay(1, 9), title: '' });
export const nextBody = (n: NextForm) => (n.on ? { type: n.type, dueAt: fromInput(n.dueAt), title: n.title || undefined } : undefined);

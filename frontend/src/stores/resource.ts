import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/api/client';

// Builds a Pinia store with list/create/update/remove for one REST resource.
export function defineResourceStore<T extends { id: string }>(id: string, path: string) {
  return defineStore(id, () => {
    const items = ref<T[]>([]);
    const loading = ref(false);
    const error = ref<string | null>(null);

    async function fetchAll() {
      loading.value = true;
      error.value = null;
      try {
        items.value = await api.get<T[]>(path);
      } catch (e) {
        error.value = e instanceof Error ? e.message : String(e);
      } finally {
        loading.value = false;
      }
    }

    async function create(payload: Partial<T>) {
      const created = await api.post<T>(path, payload);
      items.value = [created, ...items.value] as T[];
      return created;
    }

    async function update(itemId: string, payload: Partial<T>) {
      const updated = await api.patch<T>(`${path}/${itemId}`, payload);
      items.value = items.value.map((item) => (item.id === itemId ? updated : item)) as T[];
      return updated;
    }

    async function remove(itemId: string) {
      await api.delete(`${path}/${itemId}`);
      items.value = items.value.filter((item) => item.id !== itemId) as T[];
    }

    return { items, loading, error, fetchAll, create, update, remove };
  });
}

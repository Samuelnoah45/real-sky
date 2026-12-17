import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/api/client';
import type { Branch, Page, PermissionDefinition, Role, Scope, Team, User } from '@/api/types';
import { useAuthStore } from './auth';

// Lists the admin screens share for pickers: roles, branches, teams and people.
export const useOrgStore = defineStore('org', () => {
  const roles = ref<Role[]>([]);
  const branches = ref<Branch[]>([]);
  const teams = ref<Team[]>([]);
  const people = ref<User[]>([]);
  const catalogue = ref<{ scopes: Scope[]; permissions: PermissionDefinition[] } | null>(null);

  async function load() {
    const auth = useAuthStore();
    const jobs: Promise<unknown>[] = [];
    if (auth.can('roles.read')) {
      jobs.push(api.get<Role[]>('/roles').then((r) => (roles.value = r)));
      if (!catalogue.value) jobs.push(api.get<typeof catalogue.value>('/roles/permissions').then((c) => (catalogue.value = c)));
    }
    if (auth.can('branches.read')) jobs.push(api.get<Branch[]>('/branches').then((b) => (branches.value = b)));
    if (auth.can('teams.read')) jobs.push(api.get<Team[]>('/teams').then((t) => (teams.value = t)));
    if (auth.can('users.read')) {
      jobs.push(api.get<Page<User>>('/users?status=active,invited&pageSize=100&sort=fullName').then((p) => (people.value = p.data)));
    }
    await Promise.all(jobs);
  }

  const branchName = (id: string | null) => branches.value.find((b) => b.id === id)?.name ?? '—';
  const teamName = (id: string | null) => teams.value.find((t) => t.id === id)?.name ?? '—';
  const personName = (id: string | null) => people.value.find((p) => p.id === id)?.fullName ?? '—';

  return { roles, branches, teams, people, catalogue, load, branchName, teamName, personName };
});

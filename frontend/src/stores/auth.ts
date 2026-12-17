import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api, refreshSession, setAccessToken, whenSignedOut } from '@/api/client';
import type { AuthResult, Me, Scope } from '@/api/types';

const SCOPE_RANK: Record<Scope, number> = { own: 0, team: 1, branch: 2, company: 3 };

export const useAuthStore = defineStore('auth', () => {
  const me = ref<Me | null>(null);
  const ready = ref(false);
  const signedIn = computed(() => !!me.value);

  async function loadMe() {
    me.value = await api.get<Me>('/me');
  }

  async function start(result: AuthResult) {
    setAccessToken(result.accessToken);
    await loadMe();
  }

  // Runs once on page load: the refresh cookie, if any, signs the user back in.
  async function restore() {
    if (ready.value) return;
    whenSignedOut(() => {
      me.value = null;
    });
    try {
      if (await refreshSession()) await loadMe();
    } finally {
      ready.value = true;
    }
  }

  async function login(email: string, password: string) {
    await start(await api.post<AuthResult>('/auth/login', { email, password }));
  }

  async function register(body: { companyName: string; fullName: string; email: string; password: string; phone?: string }) {
    await start(await api.post<AuthResult>('/auth/register', body));
  }

  async function acceptInvitation(body: { token: string; password: string; fullName?: string; phone?: string }) {
    await start(await api.post<AuthResult>('/auth/invitation/accept', body));
  }

  async function logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      me.value = null;
    }
  }

  // can('users.invite') checks the permission; can('users.read', 'branch') also checks its scope.
  function can(permission: string, atLeast: Scope = 'own'): boolean {
    const scope = me.value?.permissions[permission];
    return !!scope && SCOPE_RANK[scope] >= SCOPE_RANK[atLeast];
  }

  function scopeOf(permission: string): Scope | null {
    return me.value?.permissions[permission] ?? null;
  }

  return { me, ready, signedIn, loadMe, restore, login, register, acceptInvitation, logout, can, scopeOf };
});

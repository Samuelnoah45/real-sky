<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Grants, PermissionDefinition, Role, Scope } from '@/api/types';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const auth = useAuthStore();
const org = useOrgStore();
const error = ref('');
const notice = ref('');

const SCOPE_LABEL: Record<Scope, string> = { own: 'Own', team: 'Team', branch: 'Branch', company: 'Company' };
const SCOPE_RANK: Record<Scope, number> = { own: 0, team: 1, branch: 2, company: 3 };

onMounted(() => org.load().catch((e) => (error.value = errorText(e))));

const groups = computed(() => {
  const out = new Map<string, PermissionDefinition[]>();
  for (const p of org.catalogue?.permissions ?? []) out.set(p.group, [...(out.get(p.group) ?? []), p]);
  return [...out.entries()];
});

// ---------- editing ----------
const editing = ref<{ id: string | null; name: string; description: string; permissions: Grants; locked: boolean } | null>(null);
const canManage = computed(() => auth.can('roles.manage'));

function startEdit(role: Role) {
  editing.value = { id: role.id, name: role.name, description: role.description ?? '', permissions: { ...role.permissions }, locked: role.isLocked || !canManage.value };
  notice.value = '';
}

function startNew(copyFrom?: Role) {
  editing.value = {
    id: null,
    name: copyFrom ? `${copyFrom.name} (copy)` : '',
    description: copyFrom?.description ?? '',
    permissions: copyFrom ? { ...copyFrom.permissions } : {},
    locked: false,
  };
  notice.value = '';
}

// The scopes you may hand out for a permission: up to the scope you hold yourself.
function allowedScopes(p: PermissionDefinition): Scope[] {
  const mine = auth.scopeOf(p.key);
  if (!mine) return [];
  if (!p.scoped) return ['company'];
  return (org.catalogue?.scopes ?? []).filter((s) => SCOPE_RANK[s] <= SCOPE_RANK[mine]);
}

function setGrant(key: string, value: string) {
  if (!editing.value) return;
  if (value === '') delete editing.value.permissions[key];
  else editing.value.permissions[key] = value as Scope;
}

async function save() {
  const e = editing.value!;
  error.value = '';
  try {
    const body = { name: e.name, description: e.description || undefined, permissions: e.permissions };
    if (e.id) await api.patch(`/roles/${e.id}`, body);
    else await api.post('/roles', body);
    notice.value = `Saved ${e.name}.`;
    editing.value = null;
    await org.load();
  } catch (err) {
    error.value = errorText(err);
  }
}

async function remove(role: Role) {
  if (!confirm(`Delete the role ${role.name}?`)) return;
  error.value = '';
  try {
    await api.delete(`/roles/${role.id}`);
    await org.load();
  } catch (err) {
    error.value = errorText(err);
  }
}

const summary = (role: Role) => `${Object.keys(role.permissions).length} permissions`;
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Roles and permissions</h2>
      <button v-if="canManage && !editing" class="btn btn-primary" @click="startNew()">New role</button>
    </div>
    <p class="muted">
      Each permission has a reach: Own covers a person's own records, Team their team's, Branch their branch's, and
      Company everything.
    </p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notice" class="success">{{ notice }}</p>

    <div v-if="!editing" class="card flush">
      <table>
        <thead><tr><th>Role</th><th>People</th><th>Permissions</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in org.roles" :key="r.id">
            <td>
              <strong>{{ r.name }}</strong>
              <span v-if="r.isSystem" class="badge">built-in</span>
              <div class="muted small">{{ r.description }}</div>
            </td>
            <td>{{ r.userCount }}</td>
            <td>{{ summary(r) }}</td>
            <td class="nowrap">
              <button class="btn-link" @click="startEdit(r)">{{ r.isLocked || !canManage ? 'View' : 'Edit' }}</button>
              <button v-if="canManage && r.assignable" class="btn-link" @click="startNew(r)">Copy</button>
              <button v-if="canManage && !r.isSystem" class="btn-link danger" @click="remove(r)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <form v-else class="card form" @submit.prevent="save">
      <div class="grid-2">
        <label>Name <input v-model="editing.name" :disabled="editing.locked" required /></label>
        <label>Description <input v-model="editing.description" :disabled="editing.locked" /></label>
      </div>
      <p v-if="editing.locked" class="muted">
        {{ canManage ? 'The Owner role always has every permission and cannot be changed.' : 'You can view this role but not change it.' }}
      </p>
      <table class="matrix">
        <tbody>
          <template v-for="[group, perms] in groups" :key="group">
            <tr><th colspan="2">{{ group }}</th></tr>
            <tr v-for="p in perms" :key="p.key">
              <td>
                {{ p.label }}
                <div class="muted small">{{ p.description }}</div>
              </td>
              <td class="nowrap">
                <select
                  :value="editing.permissions[p.key] ?? ''"
                  :disabled="editing.locked || !allowedScopes(p).length"
                  @change="setGrant(p.key, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="">No access</option>
                  <template v-if="p.scoped">
                    <option
                      v-for="s in org.catalogue?.scopes"
                      :key="s"
                      :value="s"
                      :disabled="!allowedScopes(p).includes(s)"
                    >
                      {{ SCOPE_LABEL[s] }}
                    </option>
                  </template>
                  <option v-else value="company">Allowed</option>
                </select>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <div class="actions">
        <button type="button" class="btn" @click="editing = null">{{ editing.locked ? 'Back' : 'Cancel' }}</button>
        <button v-if="!editing.locked" class="btn btn-primary">Save role</button>
      </div>
    </form>
  </div>
</template>

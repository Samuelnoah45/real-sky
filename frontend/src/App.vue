<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

interface NavLink {
  to: string;
  label: string;
  permission?: string;
}

const sales: NavLink[] = [
  { to: '/', label: 'Dashboard' },
  { to: '/properties', label: 'Properties', permission: 'properties.read' },
  { to: '/customers', label: 'Customers', permission: 'customers.read' },
  { to: '/equipment-sales', label: 'Equipment sales', permission: 'equipment_sales.read' },
];
const people: NavLink[] = [
  { to: '/users', label: 'Users', permission: 'users.read' },
  { to: '/teams', label: 'Teams', permission: 'teams.read' },
  { to: '/branches', label: 'Branches', permission: 'branches.read' },
  { to: '/roles', label: 'Roles and permissions', permission: 'roles.read' },
  { to: '/activity', label: 'Activity log', permission: 'activity.read' },
];

const visible = (links: NavLink[]) => links.filter((l) => !l.permission || auth.can(l.permission));
const peopleLinks = computed(() => visible(people));

async function signOut() {
  await auth.logout();
  router.push('/login');
}
</script>

<template>
  <RouterView v-if="route.meta.public" />
  <div v-else-if="auth.me" class="layout">
    <aside class="sidebar">
      <h1 class="brand">Real Sky</h1>
      <p class="company">{{ auth.me.company.name }}</p>
      <nav>
        <RouterLink v-for="l in visible(sales)" :key="l.to" :to="l.to">{{ l.label }}</RouterLink>
        <template v-if="peopleLinks.length">
          <p class="nav-group">People and access</p>
          <RouterLink v-for="l in peopleLinks" :key="l.to" :to="l.to">{{ l.label }}</RouterLink>
        </template>
      </nav>
      <div class="me">
        <RouterLink to="/profile">{{ auth.me.fullName }}</RouterLink>
        <span class="muted-light">{{ auth.me.role?.name }}</span>
        <button class="btn-link light" type="button" @click="signOut">Sign out</button>
      </div>
    </aside>
    <main class="content">
      <RouterView />
    </main>
  </div>
</template>

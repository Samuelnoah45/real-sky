<script setup lang="ts">
import {
  Building2,
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  Contact,
  Filter,
  GitBranch,
  HandCoins,
  History,
  House,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ShieldCheck,
  Sun,
  UserCog,
  UsersRound,
} from 'lucide-vue-next';
import { computed, ref, watch, type Component } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import BrandMark from '@/components/BrandMark.vue';
import { dark, toggleTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

interface NavLink {
  to: string;
  label: string;
  icon: Component;
  permission?: string;
}

const sales: NavLink[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/leads', label: 'Leads', icon: Filter, permission: 'leads.read' },
  { to: '/follow-ups', label: 'Follow-ups', icon: ListTodo, permission: 'follow_ups.read' },
  { to: '/visits', label: 'Visits', icon: CalendarCheck, permission: 'visits.read' },
  { to: '/customers', label: 'Customers', icon: Contact, permission: 'customers.read' },
  { to: '/sales', label: 'Sales', icon: HandCoins, permission: 'sales.read' },
  { to: '/payments', label: 'Payments', icon: Receipt, permission: 'payments.read' },
  { to: '/payment-plans', label: 'Payment plans', icon: CalendarRange, permission: 'sales.read' },
  { to: '/sites', label: 'Sites', icon: Building2, permission: 'sites.read' },
  { to: '/properties', label: 'Properties', icon: House, permission: 'properties.read' },
  { to: '/reports/leads', label: 'Lead report', icon: ChartColumn, permission: 'leads.read' },
];
const people: NavLink[] = [
  { to: '/users', label: 'Users', icon: UserCog, permission: 'users.read' },
  { to: '/teams', label: 'Teams', icon: UsersRound, permission: 'teams.read' },
  { to: '/branches', label: 'Branches', icon: GitBranch, permission: 'branches.read' },
  { to: '/roles', label: 'Roles and permissions', icon: ShieldCheck, permission: 'roles.read' },
  { to: '/activity', label: 'Activity log', icon: History, permission: 'activity.read' },
];

const visible = (links: NavLink[]) => links.filter((l) => !l.permission || auth.can(l.permission));
const peopleLinks = computed(() => visible(people));

// One user, lead, customer or site keeps its section highlighted.
const isActive = (to: string) => to !== '/' && route.path.startsWith(`${to}/`);

const initials = computed(() =>
  (auth.me?.fullName ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join(''),
);

// The rail can be collapsed to icons on desktop; the choice is remembered.
const COLLAPSE_KEY = 'real-sky.sidebar-collapsed';
const collapsed = ref(localStorage.getItem(COLLAPSE_KEY) === '1');
function toggleCollapsed() {
  collapsed.value = !collapsed.value;
  localStorage.setItem(COLLAPSE_KEY, collapsed.value ? '1' : '0');
}

// On small screens the rail is a drawer.
const navOpen = ref(false);
watch(() => route.fullPath, () => (navOpen.value = false));

async function signOut() {
  await auth.logout();
  router.push('/login');
}
</script>

<template>
  <RouterView v-if="route.meta.public" />
  <div v-else-if="auth.me" class="layout" :class="{ collapsed, 'nav-open': navOpen }">
    <header class="topbar">
      <RouterLink to="/" class="brand-link">
        <BrandMark />
        <span class="brand">Real Estate Sky</span>
      </RouterLink>
      <button class="icon-btn" type="button" aria-label="Open menu" :aria-expanded="navOpen" @click="navOpen = true">
        <Menu class="icon" />
      </button>
    </header>
    <button class="scrim" type="button" aria-label="Close menu" @click="navOpen = false"></button>

    <aside class="sidebar">
      <div class="brand-row">
        <RouterLink to="/" class="brand-link" aria-label="Real Estate Sky home">
          <BrandMark />
          <h1 class="brand">Real Estate Sky</h1>
        </RouterLink>
        <button
          class="icon-btn collapse-btn"
          type="button"
          :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          :title="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          @click="toggleCollapsed"
        >
          <component :is="collapsed ? PanelLeftOpen : PanelLeftClose" class="icon" />
        </button>
      </div>
      <p class="company" :title="auth.me.company.name">{{ auth.me.company.name }}</p>
      <nav aria-label="Main">
        <RouterLink v-for="l in visible(sales)" :key="l.to" :to="l.to" :class="{ active: isActive(l.to) }" :title="collapsed ? l.label : undefined">
          <component :is="l.icon" class="icon" /><span class="label">{{ l.label }}</span>
        </RouterLink>
        <template v-if="peopleLinks.length">
          <p class="nav-group">People and access</p>
          <RouterLink
            v-for="l in peopleLinks"
            :key="l.to"
            :to="l.to"
            :class="{ active: isActive(l.to) }"
            :title="collapsed ? l.label : undefined"
          >
            <component :is="l.icon" class="icon" /><span class="label">{{ l.label }}</span>
          </RouterLink>
        </template>
      </nav>
      <div class="me">
        <RouterLink to="/profile" class="me-link" :title="`${auth.me.fullName}: your profile`">
          <span class="avatar">{{ initials }}</span>
          <span class="me-text">
            <strong>{{ auth.me.fullName }}</strong>
            <span class="muted-light">{{ auth.me.role?.name }}</span>
          </span>
        </RouterLink>
        <button
          class="icon-btn"
          type="button"
          :aria-label="dark ? 'Switch to light mode' : 'Switch to dark mode'"
          :title="dark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggleTheme"
        >
          <component :is="dark ? Sun : Moon" class="icon" />
        </button>
        <button class="icon-btn" type="button" aria-label="Sign out" title="Sign out" @click="signOut">
          <LogOut class="icon" />
        </button>
      </div>
    </aside>
    <main class="content">
      <RouterView />
    </main>
  </div>
</template>

import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import CustomersView from '@/views/CustomersView.vue';
import DashboardView from '@/views/DashboardView.vue';
import EquipmentSalesView from '@/views/EquipmentSalesView.vue';
import PropertiesView from '@/views/PropertiesView.vue';

declare module 'vue-router' {
  interface RouteMeta {
    // Pages anyone can open, like sign-in. Everything else needs a signed-in user.
    public?: boolean;
    // The permission a page needs. Links to it are hidden without it.
    permission?: string;
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('@/views/auth/LoginView.vue'), meta: { public: true } },
    { path: '/register', name: 'register', component: () => import('@/views/auth/RegisterView.vue'), meta: { public: true } },
    { path: '/accept-invite', name: 'accept-invite', component: () => import('@/views/auth/AcceptInviteView.vue'), meta: { public: true } },
    { path: '/forgot-password', name: 'forgot-password', component: () => import('@/views/auth/ForgotPasswordView.vue'), meta: { public: true } },
    { path: '/reset-password', name: 'reset-password', component: () => import('@/views/auth/ResetPasswordView.vue'), meta: { public: true } },

    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/properties', name: 'properties', component: PropertiesView, meta: { permission: 'properties.read' } },
    { path: '/customers', name: 'customers', component: CustomersView, meta: { permission: 'customers.read' } },
    { path: '/equipment-sales', name: 'equipment-sales', component: EquipmentSalesView, meta: { permission: 'equipment_sales.read' } },

    { path: '/profile', name: 'profile', component: () => import('@/views/admin/ProfileView.vue') },
    { path: '/users', name: 'users', component: () => import('@/views/admin/UsersView.vue'), meta: { permission: 'users.read' } },
    { path: '/users/:id', name: 'user', component: () => import('@/views/admin/UserDetailView.vue'), meta: { permission: 'users.read' }, props: true },
    { path: '/roles', name: 'roles', component: () => import('@/views/admin/RolesView.vue'), meta: { permission: 'roles.read' } },
    { path: '/branches', name: 'branches', component: () => import('@/views/admin/BranchesView.vue'), meta: { permission: 'branches.read' } },
    { path: '/teams', name: 'teams', component: () => import('@/views/admin/TeamsView.vue'), meta: { permission: 'teams.read' } },
    { path: '/activity', name: 'activity', component: () => import('@/views/admin/ActivityView.vue'), meta: { permission: 'activity.read' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.restore();
  if (to.meta.public) return auth.signedIn && (to.name === 'login' || to.name === 'register') ? '/' : true;
  if (!auth.signedIn) return { name: 'login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} };
  if (to.meta.permission && !auth.can(to.meta.permission)) return '/';
  return true;
});

export default router;

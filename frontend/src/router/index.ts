import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import CustomersView from '@/views/CustomersView.vue';
import DashboardView from '@/views/DashboardView.vue';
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

    { path: '/customers/:id', name: 'customer', component: () => import('@/views/CustomerDetailView.vue'), meta: { permission: 'customers.read' }, props: true },
    { path: '/leads', name: 'leads', component: () => import('@/views/leads/LeadsView.vue'), meta: { permission: 'leads.read' } },
    { path: '/leads/:id', name: 'lead', component: () => import('@/views/leads/LeadDetailView.vue'), meta: { permission: 'leads.read' }, props: true },
    { path: '/follow-ups', name: 'follow-ups', component: () => import('@/views/leads/FollowUpsView.vue'), meta: { permission: 'follow_ups.read' } },
    { path: '/visits', name: 'visits', component: () => import('@/views/leads/VisitsView.vue'), meta: { permission: 'visits.read' } },
    { path: '/reports/leads', name: 'lead-report', component: () => import('@/views/leads/LeadReportView.vue'), meta: { permission: 'leads.read' } },
    { path: '/sites', name: 'sites', component: () => import('@/views/sites/SitesView.vue'), meta: { permission: 'sites.read' } },
    { path: '/sites/:id', name: 'site', component: () => import('@/views/sites/SiteDetailView.vue'), meta: { permission: 'sites.read' }, props: true },
    { path: '/sales', name: 'sales', component: () => import('@/views/sales/SalesView.vue'), meta: { permission: 'sales.read' } },
    { path: '/sales/:id', name: 'sale', component: () => import('@/views/sales/SaleDetailView.vue'), meta: { permission: 'sales.read' }, props: true },
    { path: '/payments', name: 'payments', component: () => import('@/views/sales/PaymentsView.vue'), meta: { permission: 'payments.read' } },
    { path: '/payment-plans', name: 'payment-plans', component: () => import('@/views/sales/PaymentPlansView.vue'), meta: { permission: 'sales.read' } },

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

import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth-guard';
import { Login } from './pages/login/login';
import { Dashboard } from './pages/dashboard/dashboard';
import { BadgeOwners } from './pages/badge-owners/badge-owners';
import { BadgeOwnerDetail } from './pages/badge-owner-detail/badge-owner-detail';
import { BadgeOwnerForm } from './pages/badge-owner-form/badge-owner-form';
import { Accounts } from './pages/accounts/accounts';
import { Infrastructure } from './pages/infrastructure/infrastructure';
import { AccessLogs } from './pages/access-logs/access-logs';
import { MyBadge } from './pages/my-badge/my-badge';
import { Account } from './pages/account/account';

// Welke rollen mogen welke pagina zien? (De API controleert het nog eens.)
const readers = ['superadmin', 'noc', 'security', 'client'];
const managers = ['superadmin', 'noc', 'client'];

export const routes: Routes = [
  { path: 'login', component: Login, canActivate: [guestGuard] },
  { path: '', component: Dashboard, canActivate: [authGuard] },
  { path: 'badge-owners', component: BadgeOwners, canActivate: [authGuard], data: { roles: readers } },
  { path: 'badge-owners/new', component: BadgeOwnerForm, canActivate: [authGuard], data: { roles: managers } },
  { path: 'badge-owners/:id', component: BadgeOwnerDetail, canActivate: [authGuard], data: { roles: readers } },
  { path: 'badge-owners/:id/edit', component: BadgeOwnerForm, canActivate: [authGuard], data: { roles: managers } },
  { path: 'access-logs', component: AccessLogs, canActivate: [authGuard], data: { roles: readers } },
  { path: 'accounts', component: Accounts, canActivate: [authGuard], data: { roles: ['superadmin', 'noc'] } },
  { path: 'infrastructure', component: Infrastructure, canActivate: [authGuard], data: { roles: ['superadmin'] } },
  { path: 'my-badge', component: MyBadge, canActivate: [authGuard], data: { roles: ['badgeowner'] } },
  { path: 'account', component: Account, canActivate: [authGuard] },
  { path: '**', redirectTo: '' },
];

import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './services/auth';
import { BadgeOwnerStore } from './services/badge-owner-store';
import { AccessLogStore } from './services/access-log-store';
import { ROLE_LABELS } from './models/user';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (auth.isLoggedIn()) {
      <div class="layout">
        <aside>
          <div class="brand"><span class="logo">▣</span> BadgeControl</div>

          <!-- Het menu hangt af van de rol. Dat is enkel gemak: de API controleert elke request opnieuw. -->
          <nav>
            <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard</a>
            @if (auth.hasRole('superadmin', 'noc', 'security', 'client')) {
              <a routerLink="/badge-owners" routerLinkActive="active">Badgeowners</a>
              <a routerLink="/access-logs" routerLinkActive="active">Toegangslog</a>
            }
            @if (auth.hasRole('superadmin', 'noc')) {
              <a routerLink="/accounts" routerLinkActive="active">
                {{ auth.hasRole('superadmin') ? 'Accounts' : 'Clients' }}
              </a>
            }
            @if (auth.hasRole('superadmin')) {
              <a routerLink="/infrastructure" routerLinkActive="active">Infrastructuur</a>
            }
            @if (auth.hasRole('badgeowner')) {
              <a routerLink="/my-badge" routerLinkActive="active">Mijn badge</a>
            }
            <a routerLink="/account" routerLinkActive="active">Wachtwoord</a>
          </nav>

          <div class="me">
            <strong>{{ auth.user()?.name }}</strong>
            <span>{{ roleLabel() }}@if (auth.user()?.companyName) { · {{ auth.user()?.companyName }} }</span>
            <button class="secondary small" (click)="logout()">Uitloggen</button>
          </div>
        </aside>

        <main>
          <router-outlet />
        </main>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styles: [`
    .layout { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
    aside { background: var(--sidebar); color: #cfd6e2; display: flex; flex-direction: column; padding: 1.25rem 0.9rem; position: sticky; top: 0; height: 100vh; }
    .brand { color: #fff; font-weight: 700; font-size: 1.1rem; display: flex; gap: 0.5rem; align-items: center; padding: 0 0.5rem 1.25rem; }
    .logo { color: #7aa2ff; }
    nav { display: flex; flex-direction: column; gap: 0.2rem; }
    nav a { color: #cfd6e2; text-decoration: none; padding: 0.55rem 0.7rem; border-radius: 8px; font-size: 0.93rem; }
    nav a:hover { background: #1f2937; color: #fff; }
    nav a.active { background: #2457d6; color: #fff; }
    .me { margin-top: auto; display: flex; flex-direction: column; gap: 0.25rem; padding: 0.75rem 0.5rem 0; border-top: 1px solid #263041; font-size: 0.85rem; }
    .me strong { color: #fff; }
    .me button { margin-top: 0.5rem; }
    main { padding: 2rem; max-width: 1200px; width: 100%; }
    @media (max-width: 800px) {
      .layout { grid-template-columns: 1fr; }
      aside { position: static; height: auto; }
      nav { flex-direction: row; flex-wrap: wrap; }
      main { padding: 1rem; }
    }
  `],
})
export class App {
  auth = inject(Auth);
  private badgeOwners = inject(BadgeOwnerStore);
  private accessLogs = inject(AccessLogStore);
  private router = inject(Router);

  roleLabel() {
    const role = this.auth.role();
    return role ? ROLE_LABELS[role] : '';
  }

  async logout() {
    await this.auth.logout();
    // De volgende gebruiker op deze computer mag niets van de vorige zien
    this.badgeOwners.clear();
    this.accessLogs.clear();
    this.router.navigate(['/login']);
  }
}

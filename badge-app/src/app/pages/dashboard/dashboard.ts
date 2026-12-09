import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { api, queryString } from '../../services/api';
import { AccessLog, REASON_LABELS } from '../../models/access-log';
import { BadgeStatus, STATUS_LABELS } from '../../models/badge-owner';

interface StatusCount {
  status: BadgeStatus;
  label: string;
  total: number;
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe],
  template: `
    <h1>Welkom, {{ auth.user()?.name }}</h1>
    <p class="subtitle">{{ intro() }}</p>

    @if (auth.hasRole('badgeowner')) {
      <div class="card">
        <h2>Jouw badge</h2>
        <p>Bekijk je badge, de ruimtes waar je binnen mag, en pas je persoonlijke gegevens aan.</p>
        <a class="button" routerLink="/my-badge">Naar mijn badge</a>
      </div>
    } @else {
      <div class="stats">
        @for (count of counts(); track count.status) {
          <a class="card stat" [routerLink]="['/badge-owners']" [queryParams]="{ status: count.status }">
            <span class="pill" [class]="count.status">{{ count.label }}</span>
            <strong>{{ count.total }}</strong>
            <span class="hint">badges</span>
          </a>
        }
      </div>

      <div class="card">
        <div class="page-head">
          <h2>Laatst geweigerde scans</h2>
          <a routerLink="/access-logs">Alles bekijken</a>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tijdstip</th><th>Badge</th><th>Persoon</th><th>Ruimte</th><th>Reden</th></tr></thead>
            <tbody>
              @for (log of deniedLogs(); track log.id) {
                <tr>
                  <td>{{ log.scannedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>{{ log.badgeNumber }}</td>
                  <td>{{ log.badgeOwnerName ?? '—' }}</td>
                  <td>{{ log.roomName ?? '—' }}</td>
                  <td><span class="pill denied">{{ reasonLabel(log.reason) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="empty">Geen geweigerde scans</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    @if (errorMessage()) {
      <p class="error">{{ errorMessage() }}</p>
    }
  `,
  styles: [`
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
    .stat { display: flex; flex-direction: column; gap: 0.4rem; text-decoration: none; color: inherit; margin: 0; }
    .stat:hover { border-color: var(--primary); }
    .stat strong { font-size: 2rem; }
    .page-head { margin-bottom: 0.5rem; }
  `],
})
export class Dashboard implements OnInit {
  auth = inject(Auth);

  counts = signal<StatusCount[]>([]);
  deniedLogs = signal<AccessLog[]>([]);
  errorMessage = signal('');

  intro() {
    switch (this.auth.role()) {
      case 'superadmin': return 'Je hebt toegang tot alles: infrastructuur, accounts en badges.';
      case 'noc': return 'Je beheert de clients en de badgeowners van alle companies.';
      case 'security': return 'Je raadpleegt de gegevens en de status van alle badgeowners.';
      case 'client': return `Je beheert de badges van ${this.auth.user()?.companyName}.`;
      default: return 'Hier vind je alles over je eigen badge.';
    }
  }

  reasonLabel(reason: string) {
    return REASON_LABELS[reason] ?? reason;
  }

  async ngOnInit() {
    if (this.auth.hasRole('badgeowner')) {
      return;
    }
    try {
      // Het aantal badges per status: de server telt, wij vragen telkens maar 1 rij op
      const statuses: BadgeStatus[] = ['active', 'not_yet_valid', 'expired', 'blocked'];
      const totals = await Promise.all(statuses.map(status =>
        api('/badge-owners' + queryString({ status: status, limit: 1 }))));
      this.counts.set(statuses.map((status, index) => ({
        status: status,
        label: STATUS_LABELS[status],
        total: totals[index].total,
      })));

      const logs = await api('/access-logs' + queryString({ granted: 0, limit: 5 }));
      this.deniedLogs.set(logs.items);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

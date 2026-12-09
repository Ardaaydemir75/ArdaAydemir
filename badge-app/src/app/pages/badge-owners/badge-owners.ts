import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { form, FormField } from '@angular/forms/signals';
import { Auth } from '../../services/auth';
import { BadgeOwnerStore } from '../../services/badge-owner-store';
import { InfraStore } from '../../services/infra-store';
import { StatusBadge } from '../../components/status-badge/status-badge';

@Component({
  selector: 'app-badge-owners',
  imports: [RouterLink, FormField, DatePipe, StatusBadge],
  template: `
    <div class="page-head">
      <div>
        <h1>Badgeowners</h1>
        <p class="subtitle">{{ store.total() }} {{ store.total() === 1 ? 'badgeowner' : 'badgeowners' }} gevonden</p>
      </div>
      @if (canManage()) {
        <a class="button" routerLink="/badge-owners/new">+ Nieuwe badgeowner</a>
      }
    </div>

    <div class="card">
      <form class="toolbar" (submit)="search($event)">
        <label class="grow">
          Zoeken
          <input type="search" placeholder="Naam, e-mail of badgenummer" [formField]="filterForm.search" />
        </label>
        <label>
          Status
          <select [formField]="filterForm.status">
            <option value="">Alle statussen</option>
            <option value="active">Actief</option>
            <option value="not_yet_valid">Nog niet geldig</option>
            <option value="expired">Verlopen</option>
            <option value="blocked">Geblokkeerd</option>
          </select>
        </label>
        <label>
          Type
          <select [formField]="filterForm.type">
            <option value="">Alle types</option>
            <option value="permanent">Langdurig</option>
            <option value="temporary">Tijdelijk</option>
          </select>
        </label>
        @if (!auth.hasRole('client')) {
          <label>
            Company
            <select [formField]="filterForm.companyId">
              <option value="">Alle companies</option>
              @for (company of infra.companies(); track company.id) {
                <option [value]="company.id">{{ company.name }}</option>
              }
            </select>
          </label>
        }
        <button type="submit">Zoeken</button>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Badge</th><th>Naam</th>
              @if (!auth.hasRole('client')) { <th>Company</th> }
              <th>Type</th><th>Geldig</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            @for (owner of store.owners(); track owner.id) {
              <tr>
                <td><code>{{ owner.badgeNumber }}</code></td>
                <td>
                  <a [routerLink]="['/badge-owners', owner.id]">{{ owner.firstName }} {{ owner.lastName }}</a>
                  <div class="hint">{{ owner.email }}</div>
                </td>
                @if (!auth.hasRole('client')) { <td>{{ owner.companyName }}</td> }
                <td>{{ owner.type === 'temporary' ? 'Tijdelijk' : 'Langdurig' }}</td>
                <td>
                  {{ owner.validFrom | date: 'dd/MM/yyyy' }}
                  @if (owner.validUntil) { – {{ owner.validUntil | date: 'dd/MM/yyyy' }} }
                </td>
                <td><app-status-badge [status]="owner.status" /></td>
                <td><div class="actions">
                  <a class="button secondary small" [routerLink]="['/badge-owners', owner.id]">Bekijken</a>
                  @if (canManage()) {
                    <button class="small" [class.danger]="!owner.blocked" [class.secondary]="owner.blocked"
                            (click)="toggleBlocked(owner.id, !owner.blocked)">
                      {{ owner.blocked ? 'Deblokkeren' : 'Blokkeren' }}
                    </button>
                  }
                </div></td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="empty">{{ store.loading() ? 'Laden…' : 'Geen badgeowners gevonden' }}</td></tr>
            }
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span>{{ rangeText() }}</span>
        <div class="actions">
          <button class="secondary small" [disabled]="store.offset() === 0" (click)="previous()">← Vorige</button>
          <button class="secondary small" [disabled]="store.offset() + store.pageSize >= store.total()" (click)="next()">Volgende →</button>
        </div>
      </div>

      @if (errorMessage()) {
        <p class="error">{{ errorMessage() }}</p>
      }
    </div>
  `,
})
export class BadgeOwners implements OnInit {
  auth = inject(Auth);
  store = inject(BadgeOwnerStore);
  infra = inject(InfraStore);

  // ?status=expired in de URL (bv. vanaf het dashboard). Komt binnen als input dankzij withComponentInputBinding().
  status = input<string>();

  // De filters als formulier. We starten met de filters die al in de store zaten.
  filterModel = signal({ ...this.store.filters() });
  filterForm = form(this.filterModel);

  errorMessage = signal('');
  canManage = computed(() => this.auth.hasRole('superadmin', 'noc', 'client'));

  rangeText = computed(() => {
    if (this.store.total() === 0) return '';
    const from = this.store.offset() + 1;
    const to = Math.min(this.store.offset() + this.store.pageSize, this.store.total());
    return `${from}–${to} van ${this.store.total()}`;
  });

  async ngOnInit() {
    const status = this.status();
    if (status) {
      this.filterModel.update(filters => ({ ...filters, status: status }));
    }
    if (!this.auth.hasRole('client')) {
      this.infra.loadCompanies().catch(() => {});   // enkel nodig voor de filter
    }
    await this.run(() => this.store.applyFilters(this.filterModel()));
  }

  search(event: Event) {
    event.preventDefault();
    this.run(() => this.store.applyFilters(this.filterModel()));
  }

  previous() {
    this.run(() => this.store.goToOffset(Math.max(this.store.offset() - this.store.pageSize, 0)));
  }

  next() {
    this.run(() => this.store.goToOffset(this.store.offset() + this.store.pageSize));
  }

  toggleBlocked(id: number, blocked: boolean) {
    this.run(() => this.store.setBlocked(id, blocked));
  }

  // Voert een actie uit en toont een fout van de server als het misloopt
  private async run(action: () => Promise<unknown>) {
    this.errorMessage.set('');
    try {
      await action();
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

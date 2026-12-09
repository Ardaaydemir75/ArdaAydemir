import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AccessLogStore } from '../../services/access-log-store';
import { REASON_LABELS } from '../../models/access-log';

// Elke scan aan een deur, gelukt of niet. Nieuwste eerst.
@Component({
  selector: 'app-access-logs',
  imports: [DatePipe, RouterLink],
  template: `
    <h1>Toegangslog</h1>
    <p class="subtitle">Elke scan aan een deur, gelukt of niet.</p>

    <div class="card">
      <div class="toolbar">
        <label>
          Resultaat
          <select [value]="store.granted()" (change)="filter($any($event.target).value)">
            <option value="">Alle scans</option>
            <option value="1">Toegelaten</option>
            <option value="0">Geweigerd</option>
          </select>
        </label>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Tijdstip</th><th>Badge</th><th>Persoon</th><th>Locatie</th><th>Resultaat</th></tr></thead>
          <tbody>
            @for (log of store.logs(); track log.id) {
              <tr>
                <td>{{ log.scannedAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                <td><code>{{ log.badgeNumber }}</code></td>
                <td>
                  @if (log.badgeOwnerId) {
                    <a [routerLink]="['/badge-owners', log.badgeOwnerId]">{{ log.badgeOwnerName }}</a>
                  } @else { — }
                </td>
                <td>{{ log.datacenterName ?? '' }} › {{ log.hallName ?? '' }} › {{ log.roomName ?? '—' }}</td>
                <td><span class="pill" [class.granted]="log.granted" [class.denied]="!log.granted">{{ reasonLabel(log.reason) }}</span></td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">Geen scans gevonden</td></tr>
            }
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span>{{ rangeText() }}</span>
        <div class="actions">
          <button class="secondary small" [disabled]="store.offset() === 0" (click)="go(store.offset() - store.pageSize)">← Nieuwer</button>
          <button class="secondary small" [disabled]="store.offset() + store.pageSize >= store.total()" (click)="go(store.offset() + store.pageSize)">Ouder →</button>
        </div>
      </div>
      @if (errorMessage()) { <p class="error">{{ errorMessage() }}</p> }
    </div>
  `,
})
export class AccessLogs implements OnInit {
  store = inject(AccessLogStore);
  errorMessage = signal('');

  rangeText = computed(() => {
    if (this.store.total() === 0) return '';
    const to = Math.min(this.store.offset() + this.store.pageSize, this.store.total());
    return `${this.store.offset() + 1}–${to} van ${this.store.total()}`;
  });

  reasonLabel(reason: string) {
    return REASON_LABELS[reason] ?? reason;
  }

  ngOnInit() {
    this.reload();
  }

  filter(granted: string) {
    this.store.granted.set(granted);
    this.go(0);
  }

  go(offset: number) {
    this.store.offset.set(Math.max(offset, 0));
    this.reload();
  }

  private async reload() {
    this.errorMessage.set('');
    try {
      await this.store.load();
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

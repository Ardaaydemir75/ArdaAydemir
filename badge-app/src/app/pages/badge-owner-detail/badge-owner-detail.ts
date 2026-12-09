import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { BadgeOwnerStore } from '../../services/badge-owner-store';
import { InfraStore } from '../../services/infra-store';
import { AccessLogStore } from '../../services/access-log-store';
import { BadgeOwner } from '../../models/badge-owner';
import { AccessLog, REASON_LABELS } from '../../models/access-log';
import { StatusBadge } from '../../components/status-badge/status-badge';

@Component({
  selector: 'app-badge-owner-detail',
  imports: [RouterLink, DatePipe, StatusBadge],
  template: `
    <a routerLink="/badge-owners">← Terug naar de lijst</a>

    @if (owner(); as owner) {
      <div class="page-head" style="margin-top: 1rem">
        <div>
          <h1>{{ owner.firstName }} {{ owner.lastName }}</h1>
          <p class="subtitle"><code>{{ owner.badgeNumber }}</code> · {{ owner.companyName }}</p>
        </div>
        @if (canManage()) {
          <div class="actions">
            <a class="button secondary" [routerLink]="['/badge-owners', owner.id, 'edit']">Wijzigen</a>
            <button [class.danger]="!owner.blocked" [class.secondary]="owner.blocked" (click)="toggleBlocked(owner)">
              {{ owner.blocked ? 'Deblokkeren' : 'Blokkeren' }}
            </button>
            <button class="danger" (click)="remove(owner)">Verwijderen</button>
          </div>
        }
      </div>

      <div class="card">
        <h2>Gegevens</h2>
        <dl class="details">
          <dt>Status</dt><dd><app-status-badge [status]="owner.status" /></dd>
          <dt>Type</dt><dd>{{ owner.type === 'temporary' ? 'Tijdelijke badge' : 'Langdurige badge' }}</dd>
          <dt>Geldig vanaf</dt><dd>{{ owner.validFrom | date: 'dd/MM/yyyy' }}</dd>
          <dt>Geldig tot</dt><dd>{{ owner.validUntil ? (owner.validUntil | date: 'dd/MM/yyyy') : 'Onbeperkt' }}</dd>
          <dt>E-mail</dt><dd>{{ owner.email }}</dd>
          <dt>Telefoon</dt><dd>{{ owner.phone ?? '—' }}</dd>
          <dt>Kan inloggen</dt><dd>{{ owner.userId ? 'Ja' : 'Nee' }}</dd>
        </dl>
      </div>

      <div class="card">
        <div class="page-head">
          <h2>Toegang tot serverruimtes</h2>
          @if (canManage() && !editingRooms()) {
            <button class="secondary small" (click)="startEditRooms(owner)">Toegang wijzigen</button>
          }
        </div>

        @if (editingRooms()) {
          <!-- Enkel de ruimtes van de company van deze badgeowner -->
          <div class="rooms">
            @for (room of companyRooms(); track room.id) {
              <label class="check">
                <input type="checkbox" [checked]="selectedRooms().includes(room.id)" (change)="toggleRoom(room.id)" />
                {{ room.datacenterName }} › {{ room.hallName }} › <strong>{{ room.name }}</strong>
              </label>
            } @empty {
              <p class="hint">Deze company heeft nog geen serverruimtes.</p>
            }
          </div>
          <div class="actions" style="margin-top: 1rem">
            <button (click)="saveRooms(owner)">Opslaan</button>
            <button class="secondary" (click)="editingRooms.set(false)">Annuleren</button>
          </div>
        } @else {
          <ul class="room-list">
            @for (room of owner.rooms; track room.id) {
              <li>{{ room.datacenterName }} › {{ room.hallName }} › <strong>{{ room.name }}</strong></li>
            } @empty {
              <li class="hint">Geen toegang tot een serverruimte</li>
            }
          </ul>
        }
      </div>

      <div class="card">
        <h2>Laatste scans</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tijdstip</th><th>Ruimte</th><th>Resultaat</th></tr></thead>
            <tbody>
              @for (log of logs(); track log.id) {
                <tr>
                  <td>{{ log.scannedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>{{ log.roomName ?? '—' }}</td>
                  <td><span class="pill" [class.granted]="log.granted" [class.denied]="!log.granted">{{ reasonLabel(log.reason) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="empty">Nog geen scans</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else if (!errorMessage()) {
      <p>Laden…</p>
    }

    @if (errorMessage()) {
      <p class="error">{{ errorMessage() }}</p>
    }
  `,
  styles: [`
    .rooms { display: flex; flex-direction: column; gap: 0.5rem; }
    .room-list { margin: 0; padding-left: 1.2rem; line-height: 1.9; }
    .page-head { margin-bottom: 0.75rem; }
  `],
})
export class BadgeOwnerDetail implements OnInit {
  private auth = inject(Auth);
  private store = inject(BadgeOwnerStore);
  private infra = inject(InfraStore);
  private accessLogs = inject(AccessLogStore);
  private router = inject(Router);

  // :id uit de URL, als input dankzij withComponentInputBinding()
  id = input.required<string>();

  owner = signal<BadgeOwner | null>(null);
  logs = signal<AccessLog[]>([]);
  errorMessage = signal('');

  editingRooms = signal(false);
  selectedRooms = signal<number[]>([]);

  canManage = computed(() => this.auth.hasRole('superadmin', 'noc', 'client'));
  companyRooms = computed(() => this.infra.rooms().filter(room => room.companyId === this.owner()?.companyId));

  reasonLabel(reason: string) {
    return REASON_LABELS[reason] ?? reason;
  }

  async ngOnInit() {
    try {
      const owner = await this.store.getOne(Number(this.id()));
      this.owner.set(owner);
      this.logs.set(await this.accessLogs.forBadgeOwner(owner.id));
    } catch (error) {
      this.errorMessage.set((error as Error).message);   // bv. 404 als het een badge van een andere company is
    }
  }

  async startEditRooms(owner: BadgeOwner) {
    try {
      await this.infra.loadRooms(this.auth.hasRole('client') ? null : owner.companyId);
      this.selectedRooms.set((owner.rooms ?? []).map(room => room.id));
      this.editingRooms.set(true);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  toggleRoom(roomId: number) {
    this.selectedRooms.update(list => list.includes(roomId) ? list.filter(id => id !== roomId) : [...list, roomId]);
  }

  async saveRooms(owner: BadgeOwner) {
    try {
      this.owner.set(await this.store.setRooms(owner.id, this.selectedRooms()));
      this.editingRooms.set(false);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  async toggleBlocked(owner: BadgeOwner) {
    try {
      const updated = await this.store.setBlocked(owner.id, !owner.blocked);
      this.owner.update(current => current ? { ...current, ...updated } : current);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  async remove(owner: BadgeOwner) {
    if (!confirm(`${owner.firstName} ${owner.lastName} en zijn badge definitief verwijderen?`)) {
      return;
    }
    try {
      await this.store.remove(owner.id);
      this.router.navigate(['/badge-owners']);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

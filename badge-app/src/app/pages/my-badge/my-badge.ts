import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { form, FormField, required, maxLength } from '@angular/forms/signals';
import { api, sendJson } from '../../services/api';
import { BadgeOwner } from '../../models/badge-owner';
import { StatusBadge } from '../../components/status-badge/status-badge';

// Voor de badgeowner zelf: je badge bekijken en je persoonlijke gegevens aanpassen.
// Geldigheid, status en toegang kan je hier niet wijzigen (de server weigert dat ook).
@Component({
  selector: 'app-my-badge',
  imports: [FormField, DatePipe, StatusBadge],
  template: `
    <h1>Mijn badge</h1>
    @if (badge(); as badge) {
      <p class="subtitle"><code>{{ badge.badgeNumber }}</code> · {{ badge.companyName }}</p>

      <div class="card">
        <h2>Badge</h2>
        <dl class="details">
          <dt>Status</dt><dd><app-status-badge [status]="badge.status" /></dd>
          <dt>Type</dt><dd>{{ badge.type === 'temporary' ? 'Tijdelijk' : 'Langdurig' }}</dd>
          <dt>Geldig</dt>
          <dd>{{ badge.validFrom | date: 'dd/MM/yyyy' }} – {{ badge.validUntil ? (badge.validUntil | date: 'dd/MM/yyyy') : 'onbeperkt' }}</dd>
          <dt>Toegang tot</dt>
          <dd>
            @for (room of badge.rooms; track room.id) {
              <div>{{ room.datacenterName }} › {{ room.hallName }} › <strong>{{ room.name }}</strong></div>
            } @empty { Geen ruimtes }
          </dd>
        </dl>
      </div>

      <form class="card" (submit)="save($event)" novalidate>
        <h2>Persoonlijke gegevens</h2>
        <div class="grid-2">
          <div class="field">
            <label>Voornaam <input [formField]="profileForm.firstName" /></label>
            @if (profileForm.firstName().touched() && profileForm.firstName().invalid()) {
              @for (error of profileForm.firstName().errors(); track error.kind) { <p class="error">{{ error.message }}</p> }
            }
          </div>
          <div class="field">
            <label>Achternaam <input [formField]="profileForm.lastName" /></label>
            @if (profileForm.lastName().touched() && profileForm.lastName().invalid()) {
              @for (error of profileForm.lastName().errors(); track error.kind) { <p class="error">{{ error.message }}</p> }
            }
          </div>
          <div class="field">
            <label>Telefoon <input type="tel" [formField]="profileForm.phone" /></label>
          </div>
          <div class="field">
            <label>E-mail <input type="email" [value]="badge.email" disabled /></label>
            <p class="hint">Je e-mailadres is je login. Vraag je client om het te wijzigen.</p>
          </div>
        </div>
        @if (errorMessage()) { <p class="error">{{ errorMessage() }}</p> }
        @if (saved()) { <p class="success">Je gegevens zijn bewaard.</p> }
        <div><button type="submit" [disabled]="profileForm().invalid()">Opslaan</button></div>
      </form>
    } @else if (errorMessage()) {
      <p class="error">{{ errorMessage() }}</p>
    } @else {
      <p>Laden…</p>
    }
  `,
  styles: [`.field { display: flex; flex-direction: column; gap: 0.3rem; }`],
})
export class MyBadge implements OnInit {
  badge = signal<BadgeOwner | null>(null);
  errorMessage = signal('');
  saved = signal(false);

  profileModel = signal({ firstName: '', lastName: '', phone: '' });
  profileForm = form(this.profileModel, (field) => {
    required(field.firstName, { message: 'Vul je voornaam in' });
    maxLength(field.firstName, 100, { message: 'Maximaal 100 tekens' });
    required(field.lastName, { message: 'Vul je achternaam in' });
    maxLength(field.lastName, 100, { message: 'Maximaal 100 tekens' });
    maxLength(field.phone, 30, { message: 'Maximaal 30 tekens' });
  });

  async ngOnInit() {
    try {
      this.showBadge(await api('/me/badge'));
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  private showBadge(badge: BadgeOwner) {
    this.badge.set(badge);
    this.profileModel.set({ firstName: badge.firstName, lastName: badge.lastName, phone: badge.phone ?? '' });
  }

  async save(event: Event) {
    event.preventDefault();
    if (this.profileForm().invalid()) {
      return;
    }
    this.errorMessage.set('');
    this.saved.set(false);
    try {
      // PATCH: we sturen enkel de velden die je zelf mag aanpassen
      this.showBadge(await sendJson('PATCH', '/me/badge', this.profileModel()));
      this.saved.set(true);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { form, FormField, required, email, minLength, maxLength, validate } from '@angular/forms/signals';
import { Auth } from '../../services/auth';
import { BadgeOwnerStore } from '../../services/badge-owner-store';
import { InfraStore } from '../../services/infra-store';
import { BadgeOwnerInput, BadgeType } from '../../models/badge-owner';

// Vandaag als JJJJ-MM-DD in Belgische tijd, voor de standaardwaarde van "geldig vanaf".
// Niet toISOString(): dat geeft de datum in UTC, en tussen middernacht en 1 uur (2 uur in de zomer) is dat nog gisteren.
function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
}

// Eén pagina voor aanmaken (/badge-owners/new) en wijzigen (/badge-owners/:id/edit)
@Component({
  selector: 'app-badge-owner-form',
  imports: [FormField, RouterLink],
  template: `
    <a [routerLink]="isEdit() ? ['/badge-owners', id()] : ['/badge-owners']">← Terug</a>
    <h1 style="margin-top: 1rem">{{ isEdit() ? 'Badgeowner wijzigen' : 'Nieuwe badgeowner' }}</h1>
    <p class="subtitle">
      {{ isEdit() ? 'Pas de gegevens en de geldigheid van de badge aan.' : 'Er wordt automatisch een uniek badgenummer aangemaakt.' }}
    </p>

    <form class="card" (submit)="save($event)" novalidate>
      @if (!auth.hasRole('client') && !isEdit()) {
        <label>
          Company
          <select [formField]="ownerForm.companyId">
            <option value="">Kies een company</option>
            @for (company of infra.companies(); track company.id) {
              <option [value]="company.id">{{ company.name }}</option>
            }
          </select>
        </label>
        @for (error of visibleErrors(ownerForm.companyId); track error.kind) {
          <p class="error">{{ error.message }}</p>
        }
      }

      <div class="grid-2">
        <div class="field">
          <label>Voornaam <input [formField]="ownerForm.firstName" /></label>
          @for (error of visibleErrors(ownerForm.firstName); track error.kind) { <p class="error">{{ error.message }}</p> }
        </div>
        <div class="field">
          <label>Achternaam <input [formField]="ownerForm.lastName" /></label>
          @for (error of visibleErrors(ownerForm.lastName); track error.kind) { <p class="error">{{ error.message }}</p> }
        </div>
        <div class="field">
          <label>E-mail <input type="email" [formField]="ownerForm.email" /></label>
          @for (error of visibleErrors(ownerForm.email); track error.kind) { <p class="error">{{ error.message }}</p> }
        </div>
        <div class="field">
          <label>Telefoon (optioneel) <input type="tel" [formField]="ownerForm.phone" /></label>
        </div>
      </div>

      <label>
        Type badge
        <select [formField]="ownerForm.type">
          <option value="permanent">Langdurig (geen einddatum)</option>
          <option value="temporary">Tijdelijk (met einddatum)</option>
        </select>
      </label>

      <div class="grid-2">
        <div class="field">
          <label>Geldig vanaf <input type="date" [formField]="ownerForm.validFrom" /></label>
          @for (error of visibleErrors(ownerForm.validFrom); track error.kind) { <p class="error">{{ error.message }}</p> }
        </div>
        @if (ownerModel().type === 'temporary') {
          <div class="field">
            <label>Geldig tot <input type="date" [formField]="ownerForm.validUntil" /></label>
            @for (error of visibleErrors(ownerForm.validUntil); track error.kind) { <p class="error">{{ error.message }}</p> }
          </div>
        }
      </div>

      @if (!isEdit()) {
        <fieldset>
          <legend>Toegang tot serverruimtes</legend>
          @for (room of availableRooms(); track room.id) {
            <label class="check">
              <input type="checkbox" [checked]="selectedRooms().includes(room.id)" (change)="toggleRoom(room.id)" />
              {{ room.datacenterName }} › {{ room.hallName }} › <strong>{{ room.name }}</strong>
            </label>
          } @empty {
            <p class="hint">{{ companyId() ? 'Deze company heeft nog geen serverruimtes.' : 'Kies eerst een company.' }}</p>
          }
        </fieldset>

        <fieldset>
          <legend>Login voor de badgeowner</legend>
          <label class="check">
            <input type="checkbox" [formField]="ownerForm.createLogin" />
            Maak een account zodat de badgeowner zelf zijn gegevens kan aanpassen
          </label>
          @if (ownerModel().createLogin) {
            <label>
              Startwachtwoord (het e-mailadres hierboven wordt de login)
              <input type="password" autocomplete="new-password" [formField]="ownerForm.password" />
            </label>
            @for (error of visibleErrors(ownerForm.password); track error.kind) { <p class="error">{{ error.message }}</p> }
          }
        </fieldset>
      }

      @if (errorMessage()) {
        <p class="error">{{ errorMessage() }}</p>
      }

      <div class="actions">
        <button type="submit" [disabled]="busy()">{{ isEdit() ? 'Opslaan' : 'Badgeowner aanmaken' }}</button>
        <a class="button secondary" [routerLink]="isEdit() ? ['/badge-owners', id()] : ['/badge-owners']">Annuleren</a>
      </div>
    </form>
  `,
  styles: [`
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    fieldset { border: 1px solid var(--line); border-radius: 8px; padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.5rem; }
    legend { font-weight: 600; font-size: 0.9rem; padding: 0 0.3rem; }
  `],
})
export class BadgeOwnerForm implements OnInit {
  auth = inject(Auth);
  infra = inject(InfraStore);
  private store = inject(BadgeOwnerStore);
  private router = inject(Router);

  // :id uit de URL. Geen id? Dan maken we een nieuwe badgeowner.
  id = input<string>();
  isEdit = computed(() => this.id() !== undefined);

  ownerModel = signal({
    companyId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    type: 'permanent' as BadgeType,
    validFrom: today(),
    validUntil: '',
    createLogin: false,
    password: '',
  });

  // Dezelfde regels als op de server. Hier voor de gebruiker, op de server voor de veiligheid.
  ownerForm = form(this.ownerModel, (field) => {
    required(field.companyId, {
      message: 'Kies een company',
      when: () => !this.auth.hasRole('client') && !this.isEdit(),
    });
    required(field.firstName, { message: 'Vul de voornaam in' });
    maxLength(field.firstName, 100, { message: 'Maximaal 100 tekens' });
    required(field.lastName, { message: 'Vul de achternaam in' });
    maxLength(field.lastName, 100, { message: 'Maximaal 100 tekens' });
    required(field.email, { message: 'Vul het e-mailadres in' });
    email(field.email, { message: 'Ongeldig e-mailadres' });
    required(field.validFrom, { message: 'Kies een begindatum' });
    // Een tijdelijke badge heeft altijd een einddatum, en die ligt niet voor de begindatum
    required(field.validUntil, {
      message: 'Een tijdelijke badge heeft een einddatum nodig',
      when: ({ valueOf }) => valueOf(field.type) === 'temporary',
    });
    validate(field.validUntil, ({ value, valueOf }) => {
      if (valueOf(field.type) === 'temporary' && value() !== '' && value() < valueOf(field.validFrom)) {
        return { kind: 'beforeStart', message: 'De einddatum ligt voor de begindatum' };
      }
      return undefined;
    });
    required(field.password, { message: 'Kies een startwachtwoord', when: ({ valueOf }) => valueOf(field.createLogin) });
    minLength(field.password, 8, { message: 'Minstens 8 tekens', when: ({ valueOf }) => valueOf(field.createLogin) });
  });

  selectedRooms = signal<number[]>([]);
  errorMessage = signal('');
  busy = signal(false);

  // De company waarvoor we ruimtes tonen: bij een client altijd zijn eigen company
  companyId = computed(() => this.auth.hasRole('client') ? this.auth.user()?.companyId ?? null : Number(this.ownerModel().companyId) || null);
  availableRooms = computed(() => this.infra.rooms().filter(room => room.companyId === this.companyId()));

  // Toon fouten pas als het veld aangeraakt is (of na een poging om op te slaan)
  visibleErrors(field: typeof this.ownerForm.firstName) {
    const state = field();
    return state.touched() && state.invalid() ? state.errors() : [];
  }

  async ngOnInit() {
    try {
      if (this.isEdit()) {
        const owner = await this.store.getOne(Number(this.id()));
        this.ownerModel.set({
          companyId: String(owner.companyId),
          firstName: owner.firstName,
          lastName: owner.lastName,
          email: owner.email,
          phone: owner.phone ?? '',
          type: owner.type,
          validFrom: owner.validFrom,
          validUntil: owner.validUntil ?? '',
          createLogin: false,
          password: '',
        });
      } else {
        if (!this.auth.hasRole('client')) {
          await this.infra.loadCompanies();
        }
        await this.infra.loadRooms();   // de server geeft een client enkel zijn eigen ruimtes
      }
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  toggleRoom(roomId: number) {
    this.selectedRooms.update(list => list.includes(roomId) ? list.filter(id => id !== roomId) : [...list, roomId]);
  }

  async save(event: Event) {
    event.preventDefault();
    this.ownerForm().markAsTouched();   // nu alle fouten tonen
    if (this.ownerForm().invalid()) {
      return;
    }

    const model = this.ownerModel();
    const input: BadgeOwnerInput = {
      firstName: model.firstName,
      lastName: model.lastName,
      email: model.email,
      phone: model.phone,
      type: model.type,
      validFrom: model.validFrom,
      validUntil: model.type === 'temporary' ? model.validUntil : '',
    };

    this.busy.set(true);
    this.errorMessage.set('');
    try {
      if (this.isEdit()) {
        const owner = await this.store.update(Number(this.id()), input);
        this.router.navigate(['/badge-owners', owner.id]);
      } else {
        // Enkel ruimtes van de gekozen company meesturen
        const roomIds = this.selectedRooms().filter(roomId => this.availableRooms().some(room => room.id === roomId));
        const owner = await this.store.create({
          ...input,
          companyId: this.companyId() ?? undefined,
          roomIds: roomIds,
          password: model.createLogin ? model.password : undefined,
        });
        this.router.navigate(['/badge-owners', owner.id]);
      }
    } catch (error) {
      this.errorMessage.set((error as Error).message);   // bv. "Dit bestaat al" bij een dubbel e-mailadres
    } finally {
      this.busy.set(false);
    }
  }
}

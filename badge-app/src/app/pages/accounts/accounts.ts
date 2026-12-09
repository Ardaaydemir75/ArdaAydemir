import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { form, FormField, required, email, minLength } from '@angular/forms/signals';
import { Auth } from '../../services/auth';
import { AccountStore } from '../../services/account-store';
import { InfraStore } from '../../services/infra-store';
import { Account, Role, ROLE_LABELS } from '../../models/user';

// Accounts beheren. De superadmin beheert alle rollen, de NOC enkel clients.
@Component({
  selector: 'app-accounts',
  imports: [FormField],
  template: `
    <h1>{{ isSuperadmin() ? 'Accounts' : 'Clients' }}</h1>
    <p class="subtitle">
      {{ isSuperadmin() ? 'Alle accounts behalve badgeowners (die maak je aan bij Badgeowners).' : 'De clients van alle companies.' }}
    </p>

    <div class="card">
      <h2>{{ editingId() ? 'Account wijzigen' : 'Nieuw account' }}</h2>
      <form (submit)="save($event)" novalidate>
        <div class="grid-2">
          <div class="field">
            <label>Naam <input [formField]="accountForm.name" /></label>
            @for (error of visibleErrors(accountForm.name); track error.kind) { <p class="error">{{ error.message }}</p> }
          </div>
          <div class="field">
            <label>E-mail <input type="email" [formField]="accountForm.email" /></label>
            @for (error of visibleErrors(accountForm.email); track error.kind) { <p class="error">{{ error.message }}</p> }
          </div>
          <div class="field">
            <label>
              Rol
              <select [formField]="accountForm.role">
                @for (role of roles(); track role) {
                  <option [value]="role">{{ roleLabel(role) }}</option>
                }
              </select>
            </label>
          </div>
          @if (accountModel().role === 'client') {
            <div class="field">
              <label>
                Company
                <select [formField]="accountForm.companyId">
                  <option value="">Kies een company</option>
                  @for (company of infra.companies(); track company.id) {
                    <option [value]="company.id">{{ company.name }}</option>
                  }
                </select>
              </label>
              @for (error of visibleErrors(accountForm.companyId); track error.kind) { <p class="error">{{ error.message }}</p> }
            </div>
          }
          <div class="field">
            <label>
              {{ editingId() ? 'Nieuw wachtwoord (leeg = niet wijzigen)' : 'Wachtwoord' }}
              <input type="password" autocomplete="new-password" [formField]="accountForm.password" />
            </label>
            @for (error of visibleErrors(accountForm.password); track error.kind) { <p class="error">{{ error.message }}</p> }
          </div>
        </div>

        @if (errorMessage()) { <p class="error">{{ errorMessage() }}</p> }
        @if (successMessage()) { <p class="success">{{ successMessage() }}</p> }

        <div class="actions">
          <button type="submit">{{ editingId() ? 'Opslaan' : 'Account aanmaken' }}</button>
          @if (editingId()) {
            <button type="button" class="secondary" (click)="resetForm()">Annuleren</button>
          }
        </div>
      </form>
    </div>

    <div class="card table-wrap">
      <table>
        <thead><tr><th>Naam</th><th>E-mail</th><th>Rol</th><th>Company</th><th></th></tr></thead>
        <tbody>
          @for (account of store.accounts(); track account.id) {
            <tr>
              <td>{{ account.name }}</td>
              <td>{{ account.email }}</td>
              <td><span class="pill neutral">{{ roleLabel(account.role) }}</span></td>
              <td>{{ account.companyName ?? '—' }}</td>
              <td><div class="actions">
                <button class="secondary small" (click)="edit(account)">Wijzigen</button>
                @if (account.id !== auth.user()?.id) {
                  <button class="danger small" (click)="remove(account)">Verwijderen</button>
                }
              </div></td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">Nog geen accounts</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [`.field { display: flex; flex-direction: column; gap: 0.3rem; }`],
})
export class Accounts implements OnInit {
  auth = inject(Auth);
  store = inject(AccountStore);
  infra = inject(InfraStore);

  isSuperadmin = computed(() => this.auth.hasRole('superadmin'));
  roles = computed<Role[]>(() => this.isSuperadmin() ? ['client', 'noc', 'security', 'superadmin'] : ['client']);

  editingId = signal<number | null>(null);
  errorMessage = signal('');
  successMessage = signal('');

  accountModel = signal({ name: '', email: '', role: 'client' as Role, companyId: '', password: '' });

  accountForm = form(this.accountModel, (field) => {
    required(field.name, { message: 'Vul een naam in' });
    required(field.email, { message: 'Vul een e-mailadres in' });
    email(field.email, { message: 'Ongeldig e-mailadres' });
    required(field.companyId, { message: 'Kies een company', when: ({ valueOf }) => valueOf(field.role) === 'client' });
    // Bij een nieuw account is het wachtwoord verplicht, bij wijzigen niet
    required(field.password, { message: 'Kies een wachtwoord', when: () => this.editingId() === null });
    minLength(field.password, 8, { message: 'Minstens 8 tekens', when: ({ value }) => value() !== '' });
  });

  roleLabel(role: Role) {
    return ROLE_LABELS[role];
  }

  visibleErrors(field: typeof this.accountForm.name) {
    const state = field();
    return state.touched() && state.invalid() ? state.errors() : [];
  }

  async ngOnInit() {
    try {
      await Promise.all([this.store.load(), this.infra.loadCompanies()]);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  edit(account: Account) {
    this.editingId.set(account.id);
    this.accountModel.set({
      name: account.name,
      email: account.email,
      role: account.role,
      companyId: account.companyId ? String(account.companyId) : '',
      password: '',
    });
    this.successMessage.set('');
  }

  resetForm() {
    this.editingId.set(null);
    this.accountForm().reset({ name: '', email: '', role: 'client', companyId: '', password: '' });
  }

  async save(event: Event) {
    event.preventDefault();
    this.accountForm().markAsTouched();
    if (this.accountForm().invalid()) {
      return;
    }

    const model = this.accountModel();
    const input = {
      name: model.name,
      email: model.email,
      role: model.role,
      companyId: model.role === 'client' ? Number(model.companyId) : undefined,
      password: model.password || undefined,
    };

    this.errorMessage.set('');
    try {
      const id = this.editingId();
      if (id) {
        await this.store.update(id, input);
        this.successMessage.set('Account gewijzigd.');
      } else {
        await this.store.create(input);
        this.successMessage.set('Account aangemaakt.');
      }
      this.resetForm();
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  async remove(account: Account) {
    if (!confirm(`Het account van ${account.name} verwijderen?`)) {
      return;
    }
    try {
      await this.store.remove(account.id);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

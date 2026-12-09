import { Component, inject, signal } from '@angular/core';
import { form, FormField, required, minLength, validate } from '@angular/forms/signals';
import { Auth } from '../../services/auth';

// Je eigen wachtwoord wijzigen (voor elke rol)
@Component({
  selector: 'app-account',
  imports: [FormField],
  template: `
    <h1>Wachtwoord wijzigen</h1>
    <p class="subtitle">Ingelogd als {{ auth.user()?.email }}</p>

    <form class="card narrow" (submit)="save($event)" novalidate>
      <label>Huidig wachtwoord <input type="password" autocomplete="current-password" [formField]="passwordForm.currentPassword" /></label>
      <label>Nieuw wachtwoord <input type="password" autocomplete="new-password" [formField]="passwordForm.newPassword" /></label>
      @if (passwordForm.newPassword().touched() && passwordForm.newPassword().invalid()) {
        @for (error of passwordForm.newPassword().errors(); track error.kind) { <p class="error">{{ error.message }}</p> }
      }
      <label>Herhaal nieuw wachtwoord <input type="password" autocomplete="new-password" [formField]="passwordForm.repeat" /></label>
      @if (passwordForm.repeat().touched() && passwordForm.repeat().invalid()) {
        @for (error of passwordForm.repeat().errors(); track error.kind) { <p class="error">{{ error.message }}</p> }
      }
      @if (errorMessage()) { <p class="error">{{ errorMessage() }}</p> }
      @if (saved()) { <p class="success">Je wachtwoord is gewijzigd.</p> }
      <div><button type="submit" [disabled]="passwordForm().invalid()">Wachtwoord wijzigen</button></div>
    </form>
  `,
  styles: [`.narrow { max-width: 460px; }`],
})
export class Account {
  auth = inject(Auth);
  errorMessage = signal('');
  saved = signal(false);

  passwordModel = signal({ currentPassword: '', newPassword: '', repeat: '' });
  passwordForm = form(this.passwordModel, (field) => {
    required(field.currentPassword);
    required(field.newPassword, { message: 'Kies een nieuw wachtwoord' });
    minLength(field.newPassword, 8, { message: 'Minstens 8 tekens' });
    validate(field.repeat, ({ value, valueOf }) =>
      value() !== valueOf(field.newPassword) ? { kind: 'mismatch', message: 'De wachtwoorden zijn niet gelijk' } : undefined);
  });

  async save(event: Event) {
    event.preventDefault();
    if (this.passwordForm().invalid()) {
      return;
    }
    this.errorMessage.set('');
    this.saved.set(false);
    try {
      await this.auth.changePassword(this.passwordModel().currentPassword, this.passwordModel().newPassword);
      this.passwordForm().reset({ currentPassword: '', newPassword: '', repeat: '' });
      this.saved.set(true);
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { form, FormField, required, email } from '@angular/forms/signals';
import { Auth } from '../../services/auth';

@Component({
  selector: 'app-login',
  imports: [FormField],
  template: `
    <div class="wrap">
      <div class="card box">
        <div class="brand"><span>▣</span> BadgeControl</div>
        <h1>Inloggen</h1>
        <p class="subtitle">Beheer van toegangsbadges voor het datacenter</p>

        <form (submit)="login($event)" novalidate>
          <label>
            E-mail
            <input type="email" autocomplete="username" [formField]="loginForm.email" />
          </label>
          @if (loginForm.email().touched() && loginForm.email().invalid()) {
            @for (error of loginForm.email().errors(); track error.kind) {
              <p class="error">{{ error.message }}</p>
            }
          }

          <label>
            Wachtwoord
            <input type="password" autocomplete="current-password" [formField]="loginForm.password" />
          </label>

          @if (errorMessage()) {
            <p class="error">{{ errorMessage() }}</p>
          }

          <button type="submit" [disabled]="loginForm().invalid() || busy()">
            {{ busy() ? 'Bezig…' : 'Inloggen' }}
          </button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .wrap { min-height: 100vh; display: grid; place-items: center; padding: 1rem; background: linear-gradient(135deg, #111827, #1e3a8a); }
    .box { width: 100%; max-width: 400px; padding: 2rem; }
    .brand { font-weight: 700; color: var(--primary); margin-bottom: 1.5rem; }
  `],
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);

  loginModel = signal({ email: '', password: '' });

  loginForm = form(this.loginModel, (field) => {
    required(field.email, { message: 'Vul je e-mailadres in' });
    email(field.email, { message: 'Ongeldig e-mailadres' });
    required(field.password);
  });

  errorMessage = signal('');
  busy = signal(false);

  async login(event: Event) {
    event.preventDefault();   // geen pagina herladen
    if (this.loginForm().invalid()) {
      return;
    }

    this.busy.set(true);
    this.errorMessage.set('');
    try {
      await this.auth.login(this.loginModel().email, this.loginModel().password);
      this.router.navigate(['/']);
    } catch (error) {
      this.errorMessage.set((error as Error).message);   // bv. "E-mail of wachtwoord is fout"
    } finally {
      this.busy.set(false);
    }
  }
}

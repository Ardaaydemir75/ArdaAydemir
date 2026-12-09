import { Service, computed, signal } from '@angular/core';
import { api, sendJson } from './api';
import { Role, User } from '../models/user';

// Eén service die weet wie er ingelogd is. Elk component dat inject(Auth) doet, krijgt hetzelfde exemplaar.
@Service()
export class Auth {
  // null: niemand ingelogd
  user = signal<User | null>(null);

  isLoggedIn = computed(() => this.user() !== null);
  role = computed(() => this.user()?.role ?? null);

  // Heeft de ingelogde gebruiker een van deze rollen?
  hasRole(...roles: Role[]) {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  async login(email: string, password: string) {
    // De server zet het token in een httpOnly cookie en stuurt de gebruiker terug.
    const user = await sendJson('POST', '/login', { email: email, password: password });
    this.user.set(user);
  }

  async logout() {
    await api('/logout', { method: 'POST' });
    this.user.set(null);
  }

  // Vraag de server wie er ingelogd is. Geen of een verlopen cookie? Dan is user null.
  async loadMe() {
    try {
      const user = await api('/me');
      this.user.set(user);
    } catch {
      this.user.set(null);
    }
  }

  async changePassword(currentPassword: string, newPassword: string) {
    await sendJson('PATCH', '/me/password', { currentPassword: currentPassword, newPassword: newPassword });
  }
}

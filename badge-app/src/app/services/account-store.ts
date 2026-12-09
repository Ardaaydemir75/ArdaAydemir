import { Service, signal } from '@angular/core';
import { api, sendJson } from './api';
import { Account, Role } from '../models/user';

export interface AccountInput {
  email: string;
  name: string;
  role: Role;
  companyId?: number;
  password?: string;
}

// Accounts beheren. De superadmin ziet alle accounts, de NOC enkel de clients (dat beslist de server).
@Service()
export class AccountStore {
  accounts = signal<Account[]>([]);

  async load() {
    this.accounts.set(await api('/users'));
  }

  async create(input: AccountInput) {
    const account: Account = await sendJson('POST', '/users', input);
    this.accounts.update(list => [...list, account]);
  }

  async update(id: number, input: AccountInput) {
    const account: Account = await sendJson('PUT', '/users/' + id, input);
    this.accounts.update(list => list.map(item => item.id === id ? account : item));
  }

  async remove(id: number) {
    await api('/users/' + id, { method: 'DELETE' });
    this.accounts.update(list => list.filter(item => item.id !== id));
  }
}

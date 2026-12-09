import { Service, signal } from '@angular/core';
import { api, queryString, sendJson } from './api';
import { BadgeOwner, BadgeOwnerInput, Page } from '../models/badge-owner';

export interface BadgeOwnerFilters {
  search: string;
  status: string;
  type: string;
  companyId: string;
}

// Alles over badgeowners. De lijst en de filters zitten in signals,
// zodat de lijst bewaard blijft als je naar een detailpagina gaat en terugkomt.
@Service()
export class BadgeOwnerStore {
  readonly pageSize = 10;

  owners = signal<BadgeOwner[]>([]);
  total = signal(0);
  offset = signal(0);
  filters = signal<BadgeOwnerFilters>({ search: '', status: '', type: '', companyId: '' });
  loading = signal(false);

  async load() {
    this.loading.set(true);
    try {
      const page: Page<BadgeOwner> = await api('/badge-owners' + queryString({
        ...this.filters(),
        limit: this.pageSize,
        offset: this.offset(),
      }));
      this.owners.set(page.items);
      this.total.set(page.total);
    } finally {
      this.loading.set(false);
    }
  }

  // Nieuwe filters: terug naar de eerste pagina
  async applyFilters(filters: BadgeOwnerFilters) {
    this.filters.set(filters);
    this.offset.set(0);
    await this.load();
  }

  async goToOffset(offset: number) {
    this.offset.set(offset);
    await this.load();
  }

  getOne(id: number): Promise<BadgeOwner> {
    return api('/badge-owners/' + id);
  }

  create(input: BadgeOwnerInput): Promise<BadgeOwner> {
    return sendJson('POST', '/badge-owners', input);
  }

  update(id: number, input: BadgeOwnerInput): Promise<BadgeOwner> {
    return sendJson('PUT', '/badge-owners/' + id, input);
  }

  async setBlocked(id: number, blocked: boolean): Promise<BadgeOwner> {
    // Eerst de server, dan de signal: zo toont de lijst wat er echt in de database staat
    const owner: BadgeOwner = await sendJson('PATCH', `/badge-owners/${id}/status`, { blocked: blocked });
    this.owners.update(list => list.map(item => item.id === id ? { ...item, ...owner } : item));
    return owner;
  }

  setRooms(id: number, roomIds: number[]): Promise<BadgeOwner> {
    return sendJson('PUT', `/badge-owners/${id}/rooms`, { roomIds: roomIds });
  }

  async remove(id: number) {
    await api('/badge-owners/' + id, { method: 'DELETE' });
    this.owners.update(list => list.filter(item => item.id !== id));
    this.total.update(total => total - 1);
  }

  // Bij uitloggen: niets van de vorige gebruiker laten staan
  clear() {
    this.owners.set([]);
    this.total.set(0);
    this.offset.set(0);
    this.filters.set({ search: '', status: '', type: '', companyId: '' });
  }
}

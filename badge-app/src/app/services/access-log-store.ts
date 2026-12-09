import { Service, signal } from '@angular/core';
import { api, queryString } from './api';
import { AccessLog } from '../models/access-log';
import { Page } from '../models/badge-owner';

// De scans aan de deuren. De server bepaalt wat je mag zien (een client enkel zijn eigen ruimtes).
@Service()
export class AccessLogStore {
  readonly pageSize = 20;

  logs = signal<AccessLog[]>([]);
  total = signal(0);
  offset = signal(0);
  granted = signal('');   // '' = alles, '1' = toegelaten, '0' = geweigerd

  async load() {
    const page: Page<AccessLog> = await api('/access-logs' + queryString({
      granted: this.granted(),
      limit: this.pageSize,
      offset: this.offset(),
    }));
    this.logs.set(page.items);
    this.total.set(page.total);
  }

  // Enkel de scans van één badgeowner (voor de detailpagina)
  async forBadgeOwner(badgeOwnerId: number): Promise<AccessLog[]> {
    const page: Page<AccessLog> = await api('/access-logs' + queryString({ badgeOwnerId: badgeOwnerId, limit: 10 }));
    return page.items;
  }

  clear() {
    this.logs.set([]);
    this.total.set(0);
    this.offset.set(0);
    this.granted.set('');
  }
}

import { Service, signal } from '@angular/core';
import { api, queryString, sendJson } from './api';
import { Company, Datacenter, Room, Scanner } from '../models/infra';

// Companies, datacenters, zalen, serverruimtes en scanners.
@Service()
export class InfraStore {
  companies = signal<Company[]>([]);
  datacenters = signal<Datacenter[]>([]);
  rooms = signal<Room[]>([]);
  scanners = signal<Scanner[]>([]);

  async loadCompanies() {
    this.companies.set(await api('/companies'));
  }

  async loadDatacenters() {
    this.datacenters.set(await api('/datacenters'));
  }

  // Een client krijgt van de server altijd enkel zijn eigen ruimtes
  async loadRooms(companyId: number | null = null) {
    this.rooms.set(await api('/rooms' + queryString({ companyId: companyId })));
  }

  async loadScanners() {
    this.scanners.set(await api('/scanners'));
  }

  async addCompany(name: string, vatNumber: string) {
    const company: Company = await sendJson('POST', '/companies', { name: name, vatNumber: vatNumber });
    this.companies.update(list => [...list, { ...company, clientCount: 0, badgeOwnerCount: 0, roomCount: 0 }]);
  }

  async removeCompany(id: number) {
    await api('/companies/' + id, { method: 'DELETE' });
    this.companies.update(list => list.filter(item => item.id !== id));
  }

  async addDatacenter(name: string, city: string) {
    const datacenter: Datacenter = await sendJson('POST', '/datacenters', { name: name, city: city });
    this.datacenters.update(list => [...list, datacenter]);
  }

  async removeDatacenter(id: number) {
    await api('/datacenters/' + id, { method: 'DELETE' });
    this.datacenters.update(list => list.filter(item => item.id !== id));
  }

  async addHall(datacenterId: number, name: string) {
    const hall = await sendJson('POST', `/datacenters/${datacenterId}/halls`, { name: name });
    this.datacenters.update(list => list.map(dc => dc.id === datacenterId ? { ...dc, halls: [...dc.halls, hall] } : dc));
  }

  async removeHall(datacenterId: number, hallId: number) {
    await api('/halls/' + hallId, { method: 'DELETE' });
    this.datacenters.update(list => list.map(dc =>
      dc.id === datacenterId ? { ...dc, halls: dc.halls.filter(hall => hall.id !== hallId) } : dc));
  }

  async addRoom(name: string, hallId: number, companyId: number) {
    const room: Room = await sendJson('POST', '/rooms', { name: name, hallId: hallId, companyId: companyId });
    this.rooms.update(list => [...list, room]);
  }

  async removeRoom(id: number) {
    await api('/rooms/' + id, { method: 'DELETE' });
    this.rooms.update(list => list.filter(item => item.id !== id));
  }

  // Geeft de nieuwe scanner terug, met de API-key die je maar één keer ziet
  async addScanner(roomId: number, name: string): Promise<Scanner> {
    const scanner: Scanner = await sendJson('POST', `/rooms/${roomId}/scanners`, { name: name });
    await this.loadScanners();
    return scanner;
  }

  async removeScanner(id: number) {
    await api('/scanners/' + id, { method: 'DELETE' });
    this.scanners.update(list => list.filter(item => item.id !== id));
  }
}

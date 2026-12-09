import { Component, inject, OnInit, signal } from '@angular/core';
import { form, FormField, required } from '@angular/forms/signals';
import { InfraStore } from '../../services/infra-store';

// Enkel voor de superadmin: companies, datacenters, zalen, serverruimtes en scanners.
@Component({
  selector: 'app-infrastructure',
  imports: [FormField],
  template: `
    <h1>Infrastructuur</h1>
    <p class="subtitle">Companies hebben serverruimtes in zalen, verspreid over meerdere datacenters.</p>

    @if (errorMessage()) {
      <p class="error card">{{ errorMessage() }}</p>
    }

    <!-- Companies -->
    <div class="card">
      <h2>Companies</h2>
      <form class="inline" (submit)="addCompany($event)" novalidate>
        <input placeholder="Naam" [formField]="companyForm.name" />
        <input placeholder="Btw-nummer (optioneel)" [formField]="companyForm.vatNumber" />
        <button type="submit" [disabled]="companyForm().invalid()">Toevoegen</button>
      </form>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Naam</th><th>Btw</th><th>Clients</th><th>Badges</th><th>Ruimtes</th><th></th></tr></thead>
          <tbody>
            @for (company of infra.companies(); track company.id) {
              <tr>
                <td>{{ company.name }}</td>
                <td>{{ company.vatNumber ?? '—' }}</td>
                <td>{{ company.clientCount }}</td>
                <td>{{ company.badgeOwnerCount }}</td>
                <td>{{ company.roomCount }}</td>
                <td><button class="danger small" (click)="run(infra.removeCompany(company.id))">Verwijderen</button></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Datacenters en zalen -->
    <div class="card">
      <h2>Datacenters en zalen</h2>
      <form class="inline" (submit)="addDatacenter($event)" novalidate>
        <input placeholder="Naam datacenter" [formField]="datacenterForm.name" />
        <input placeholder="Stad" [formField]="datacenterForm.city" />
        <button type="submit" [disabled]="datacenterForm().invalid()">Toevoegen</button>
      </form>
      @for (dc of infra.datacenters(); track dc.id) {
        <div class="dc">
          <div class="page-head">
            <strong>{{ dc.name }} <span class="hint">· {{ dc.city }}</span></strong>
            <button class="danger small" (click)="run(infra.removeDatacenter(dc.id))">Verwijderen</button>
          </div>
          <div class="halls">
            @for (hall of dc.halls; track hall.id) {
              <span class="pill neutral">
                {{ hall.name }}
                <button class="link" title="Zaal verwijderen" (click)="run(infra.removeHall(dc.id, hall.id))">×</button>
              </span>
            }
            <form class="inline small" (submit)="addHall($event, dc.id, hallName.value); hallName.value = ''">
              <input #hallName placeholder="Nieuwe zaal" />
              <button type="submit" class="secondary small">+ Zaal</button>
            </form>
          </div>
        </div>
      }
    </div>

    <!-- Serverruimtes -->
    <div class="card">
      <h2>Serverruimtes</h2>
      <form class="inline" (submit)="addRoom($event)" novalidate>
        <input placeholder="Naam ruimte" [formField]="roomForm.name" />
        <select [formField]="roomForm.hallId">
          <option value="">Kies een zaal</option>
          @for (dc of infra.datacenters(); track dc.id) {
            <optgroup [label]="dc.name">
              @for (hall of dc.halls; track hall.id) {
                <option [value]="hall.id">{{ hall.name }}</option>
              }
            </optgroup>
          }
        </select>
        <select [formField]="roomForm.companyId">
          <option value="">Kies een company</option>
          @for (company of infra.companies(); track company.id) {
            <option [value]="company.id">{{ company.name }}</option>
          }
        </select>
        <button type="submit" [disabled]="roomForm().invalid()">Toevoegen</button>
      </form>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Ruimte</th><th>Company</th><th>Datacenter</th><th>Zaal</th><th></th></tr></thead>
          <tbody>
            @for (room of infra.rooms(); track room.id) {
              <tr>
                <td>{{ room.name }}</td>
                <td>{{ room.companyName }}</td>
                <td>{{ room.datacenterName }}</td>
                <td>{{ room.hallName }}</td>
                <td><div class="actions">
                  <button class="secondary small" (click)="addScanner(room.id, room.name)">+ Scanner</button>
                  <button class="danger small" (click)="run(infra.removeRoom(room.id))">Verwijderen</button>
                </div></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Scanners -->
    <div class="card">
      <h2>Scanners</h2>
      @if (newKey()) {
        <div class="key-box">
          <strong>Nieuwe API-key (je ziet hem maar één keer!):</strong><br />{{ newKey() }}
        </div>
      }
      <div class="table-wrap">
        <table>
          <thead><tr><th>Scanner</th><th>Ruimte</th><th>Company</th><th></th></tr></thead>
          <tbody>
            @for (scanner of infra.scanners(); track scanner.id) {
              <tr>
                <td>{{ scanner.name }}</td>
                <td>{{ scanner.roomName }}</td>
                <td>{{ scanner.companyName }}</td>
                <td><button class="danger small" (click)="run(infra.removeScanner(scanner.id))">Verwijderen</button></td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">Nog geen scanners</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [`
    form.inline { flex-direction: row; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
    form.inline input, form.inline select { flex: 1; min-width: 150px; }
    form.inline.small { margin: 0; flex-wrap: nowrap; }
    form.inline.small input { min-width: 120px; padding: 0.3rem 0.5rem; }
    .dc { border-top: 1px solid var(--line); padding: 0.75rem 0; }
    .dc .page-head { margin-bottom: 0.5rem; align-items: center; }
    .halls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    button.link { background: none; border: 0; color: inherit; padding: 0 0 0 0.3rem; font-size: 1rem; }
    .key-box { margin-bottom: 1rem; }
  `],
})
export class Infrastructure implements OnInit {
  infra = inject(InfraStore);
  errorMessage = signal('');
  newKey = signal('');

  companyModel = signal({ name: '', vatNumber: '' });
  companyForm = form(this.companyModel, (field) => {
    required(field.name);
  });

  datacenterModel = signal({ name: '', city: '' });
  datacenterForm = form(this.datacenterModel, (field) => {
    required(field.name);
    required(field.city);
  });

  roomModel = signal({ name: '', hallId: '', companyId: '' });
  roomForm = form(this.roomModel, (field) => {
    required(field.name);
    required(field.hallId);
    required(field.companyId);
  });

  async ngOnInit() {
    await this.run(Promise.all([
      this.infra.loadCompanies(),
      this.infra.loadDatacenters(),
      this.infra.loadRooms(),
      this.infra.loadScanners(),
    ]));
  }

  // Wacht op een actie en toon de fout van de server, bv. "wordt nog gebruikt" (409)
  async run(action: Promise<unknown>) {
    this.errorMessage.set('');
    try {
      await action;
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }

  async addCompany(event: Event) {
    event.preventDefault();
    const model = this.companyModel();
    await this.run(this.infra.addCompany(model.name, model.vatNumber));
    if (!this.errorMessage()) this.companyForm().reset({ name: '', vatNumber: '' });
  }

  async addDatacenter(event: Event) {
    event.preventDefault();
    const model = this.datacenterModel();
    await this.run(this.infra.addDatacenter(model.name, model.city));
    if (!this.errorMessage()) this.datacenterForm().reset({ name: '', city: '' });
  }

  async addHall(event: Event, datacenterId: number, name: string) {
    event.preventDefault();
    if (name.trim() === '') return;
    await this.run(this.infra.addHall(datacenterId, name.trim()));
  }

  async addRoom(event: Event) {
    event.preventDefault();
    const model = this.roomModel();
    await this.run(this.infra.addRoom(model.name, Number(model.hallId), Number(model.companyId)));
    if (!this.errorMessage()) {
      this.roomForm().reset({ name: '', hallId: '', companyId: '' });
      await this.run(this.infra.loadCompanies());   // het aantal ruimtes per company is veranderd
    }
  }

  async addScanner(roomId: number, roomName: string) {
    const name = prompt('Naam van de scanner:', 'Scanner ' + roomName);
    if (!name) return;
    this.errorMessage.set('');
    try {
      const scanner = await this.infra.addScanner(roomId, name);
      this.newKey.set(scanner.apiKey ?? '');
    } catch (error) {
      this.errorMessage.set((error as Error).message);
    }
  }
}

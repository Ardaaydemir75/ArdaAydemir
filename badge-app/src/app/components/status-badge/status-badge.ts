import { Component, computed, input } from '@angular/core';
import { BadgeStatus, STATUS_LABELS } from '../../models/badge-owner';

// Een gekleurd label met de status van een badge, bv. <app-status-badge [status]="owner.status" />
@Component({
  selector: 'app-status-badge',
  template: `<span class="pill" [class]="status()">{{ label() }}</span>`,
})
export class StatusBadge {
  status = input.required<BadgeStatus>();
  label = computed(() => STATUS_LABELS[this.status()]);
}

export interface AccessLog {
  id: number;
  badgeNumber: string;
  granted: boolean;
  reason: string;
  scannedAt: string;
  roomName: string | null;
  hallName: string | null;
  datacenterName: string | null;
  badgeOwnerId: number | null;
  badgeOwnerName: string | null;
}

export const REASON_LABELS: Record<string, string> = {
  granted: 'Toegang verleend',
  unknown_badge: 'Onbekende badge',
  blocked: 'Badge geblokkeerd',
  not_yet_valid: 'Nog niet geldig',
  expired: 'Badge verlopen',
  no_access: 'Geen toegang tot ruimte',
};

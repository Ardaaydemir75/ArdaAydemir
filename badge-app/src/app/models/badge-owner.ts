export type BadgeStatus = 'active' | 'blocked' | 'expired' | 'not_yet_valid';
export type BadgeType = 'permanent' | 'temporary';

export interface RoomAccess {
  id: number;
  name: string;
  hallName: string;
  datacenterName: string;
}

export interface BadgeOwner {
  id: number;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  type: BadgeType;
  validFrom: string;          // JJJJ-MM-DD
  validUntil: string | null;  // null bij een vaste badge
  blocked: boolean;
  status: BadgeStatus;        // berekend door de server
  companyId: number;
  companyName: string;
  userId: number | null;      // ingevuld als de badgeowner kan inloggen
  rooms?: RoomAccess[];       // enkel bij het opvragen van één badgeowner
}

// Wat je naar de server stuurt om een badgeowner aan te maken of te wijzigen
export interface BadgeOwnerInput {
  companyId?: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  type: BadgeType;
  validFrom: string;
  validUntil: string;
  roomIds?: number[];
  password?: string;
}

// Een pagina uit een lijst met paginatie
export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export const STATUS_LABELS: Record<BadgeStatus, string> = {
  active: 'Actief',
  blocked: 'Geblokkeerd',
  expired: 'Verlopen',
  not_yet_valid: 'Nog niet geldig',
};

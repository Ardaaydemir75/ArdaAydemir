export type Role = 'superadmin' | 'noc' | 'security' | 'client' | 'badgeowner';

// De ingelogde gebruiker, zoals GET /me hem terugstuurt
export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  companyId: number | null;     // enkel bij een client of een badgeowner
  companyName: string | null;
  badgeOwnerId: number | null;  // enkel bij een badgeowner
}

// Een account in het beheer (GET /users)
export interface Account {
  id: number;
  email: string;
  name: string;
  role: Role;
  companyId: number | null;
  companyName: string | null;
  createdAt: string;
}

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Superadmin',
  noc: 'NOC admin',
  security: 'Security',
  client: 'Client',
  badgeowner: 'Badgeowner',
};

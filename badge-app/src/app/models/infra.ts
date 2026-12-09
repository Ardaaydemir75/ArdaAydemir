export interface Company {
  id: number;
  name: string;
  vatNumber: string | null;
  clientCount?: number;
  badgeOwnerCount?: number;
  roomCount?: number;
}

export interface Hall {
  id: number;
  datacenterId: number;
  name: string;
}

export interface Datacenter {
  id: number;
  name: string;
  city: string;
  halls: Hall[];
}

export interface Room {
  id: number;
  name: string;
  companyId: number;
  companyName: string;
  hallId: number;
  hallName: string;
  datacenterId: number;
  datacenterName: string;
}

export interface Scanner {
  id: number;
  name: string;
  roomId: number;
  roomName: string;
  companyName: string;
  apiKey?: string;   // enkel één keer, net na het aanmaken
}

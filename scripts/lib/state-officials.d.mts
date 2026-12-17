export const OPENSTATES_JURISDICTIONS: string[];

export interface StateOfficial {
  name: string;
  district: string;
  party?: string;
  phone?: string;
  email?: string;
  website?: string;
  office?: string;
}

export interface StateOfficeRecord {
  classification?: string;
  address?: string;
  voice?: string;
}

export interface StateDirectory {
  upper: Record<string, StateOfficial[]>;
  lower: Record<string, StateOfficial[]>;
}

export interface CensusAddressMatch {
  matchedAddress: string;
  state: string;
  cd: string | null;
  upper: string | null;
  lower: string | null;
}

export type Chamber = 'upper' | 'lower';

export function parseCsv(text: string): Record<string, string>[];
export function parseOfficesFromYaml(yml: string): { id: string; offices: StateOfficeRecord[] } | null;
export function normalizeParty(raw: string): string;
export function pickPhone(row: Record<string, string>): string | undefined;
export function pickOffice(row: Record<string, string>): string | undefined;
export function pickEmail(row: Record<string, string>): string | undefined;
export function pickOfficialWebsite(links: string): string | undefined;
export function normalizeDistrictKey(label: string): string;
export function parseStateOfficialsCsv(
  csvText: string,
  officesById?: Map<string, StateOfficeRecord[]>,
): StateDirectory & { count: number };
export function matchStateDistrict(stateDir: StateDirectory | undefined, chamber: Chamber, censusDistrictLabel: string): StateOfficial[];
export function parseCensusGeographies(payload: unknown): CensusAddressMatch | null;
export function formatStateRole(
  stateCode: string,
  stateName: string,
  chamber: Chamber,
  censusLabel: string,
  officialDistrict?: string,
): string;
export function formatChamberHeading(stateCode: string, chamber: Chamber): string;

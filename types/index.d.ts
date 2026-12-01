export declare const IBAN_COUNTRY_LENGTHS: Readonly<Record<string, number>>;

export interface IbanValidationResult {
  valid: boolean;
  countryCode: string | null;
  normalized: string;
  expectedLength: number | null;
  actualLength: number;
  reason: string | null;
}

export interface LeitwegValidationOptions {
  /** Whether to verify the KoSIT ISO 7064 Mod-97-10 check digits. Defaults to true. */
  verifyChecksum?: boolean;
}

export interface LeitwegValidationResult {
  valid: boolean;
  normalized: string;
  coarseRouting: string | null;
  fineRouting: string | null;
  checkDigits: string | null;
  reason: string | null;
}

export interface LuhnValidationResult {
  valid: boolean;
  normalized: string;
  length: number;
  reason: string | null;
}

export interface En16931PreFlightInput {
  profile?: string;
  leitwegId?: string;
  sellerIban?: string;
  sellerEmail?: string;
  taxCategory?: string;
  buyerVatId?: string;
}

export interface En16931PreFlightIssue {
  code: string;
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface En16931PreFlightResult {
  valid: boolean;
  issues: En16931PreFlightIssue[];
}

export declare function computeMod97(alphanumeric: string): number;
export declare function computeLeitwegCheckDigits(coarseRouting: string, fineRouting: string): string;
export declare function validateIban(iban: string): IbanValidationResult;
export declare function validateLeitwegId(
  value: string,
  options?: LeitwegValidationOptions
): LeitwegValidationResult;
export declare function validateLuhn(digits: string): LuhnValidationResult;
export declare function validateEn16931PreFlight(
  input?: En16931PreFlightInput
): En16931PreFlightResult;

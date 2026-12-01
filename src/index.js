/**
 * Official ISO 13616 / SWIFT IBAN Registry country lengths.
 * Covers all 74 classic ISO 13616 countries plus newer SWIFT registry additions (89 total).
 */
export const IBAN_COUNTRY_LENGTHS = Object.freeze({
  AD: 24,
  AE: 23,
  AL: 28,
  AT: 20,
  AZ: 28,
  BA: 20,
  BE: 16,
  BG: 22,
  BH: 22,
  BI: 27,
  BR: 29,
  BY: 28,
  CH: 21,
  CR: 22,
  CY: 28,
  CZ: 24,
  DE: 22,
  DJ: 27,
  DK: 18,
  DO: 28,
  EE: 20,
  EG: 29,
  ES: 24,
  FI: 18,
  FK: 18,
  FO: 18,
  FR: 27,
  GB: 22,
  GE: 22,
  GI: 23,
  GL: 18,
  GR: 27,
  GT: 28,
  HN: 28,
  HR: 21,
  HU: 28,
  IE: 22,
  IL: 23,
  IQ: 23,
  IS: 26,
  IT: 27,
  JO: 30,
  KW: 30,
  KZ: 20,
  LB: 28,
  LC: 32,
  LI: 21,
  LT: 20,
  LU: 20,
  LV: 21,
  LY: 25,
  MC: 27,
  MD: 24,
  ME: 22,
  MK: 19,
  MN: 20,
  MR: 27,
  MT: 31,
  MU: 30,
  NI: 28,
  NL: 18,
  NO: 15,
  OM: 23,
  PK: 24,
  PL: 28,
  PS: 29,
  PT: 25,
  QA: 29,
  RO: 24,
  RS: 22,
  RU: 33,
  SA: 24,
  SC: 31,
  SD: 18,
  SE: 24,
  SI: 19,
  SK: 24,
  SM: 27,
  SO: 23,
  ST: 25,
  SV: 28,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  VA: 22,
  VG: 24,
  XK: 20,
  YE: 30,
});

const LEITWEG_REGEX = /^(\d{2,12})-([A-Za-z0-9]{1,30})-(\d{2})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VAT_ID_REGEX = /^[A-Z]{2}[A-Z0-9]{2,12}$/;
const VALID_TAX_CATEGORIES = new Set(['S', 'Z', 'E', 'AE', 'K', 'G', 'O', 'L', 'M']);

/**
 * Computes ISO 7064 Mod-97 remainder over an uppercase alphanumeric string
 * where A=10 .. Z=35, without BigInt or floating-point precision loss.
 *
 * @param {string} alphanumeric
 * @returns {number}
 */
export function computeMod97(alphanumeric) {
  let remainder = 0;
  for (let i = 0; i < alphanumeric.length; i++) {
    const code = alphanumeric.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const value = code - 55; // A(65) -> 10 .. Z(90) -> 35
      remainder = (remainder * 100 + value) % 97;
    } else {
      throw new RangeError(`Unsupported Mod-97 character: ${alphanumeric[i]}`);
    }
  }
  return remainder;
}

/**
 * Computes the 2-digit ISO 7064 Mod-97-10 check digits for a German Leitweg-ID
 * from its coarse routing (Grobadressierung) and fine routing (Feinadressierung).
 *
 * @param {string} coarseRouting
 * @param {string} fineRouting
 * @returns {string}
 */
export function computeLeitwegCheckDigits(coarseRouting, fineRouting) {
  const payload = `${String(coarseRouting).trim()}${String(fineRouting).trim()}`.toUpperCase();
  const remainder = computeMod97(`${payload}00`);
  const check = 98 - remainder;
  return String(check).padStart(2, '0');
}

/**
 * Validates an IBAN using ISO 13616 country lengths and ISO 7064 Mod-97 checksum.
 *
 * @param {string} iban
 * @returns {{
 *   valid: boolean,
 *   countryCode: string | null,
 *   normalized: string,
 *   expectedLength: number | null,
 *   actualLength: number,
 *   reason: string | null
 * }}
 */
export function validateIban(iban) {
  if (typeof iban !== 'string') {
    return {
      valid: false,
      countryCode: null,
      normalized: '',
      expectedLength: null,
      actualLength: 0,
      reason: 'IBAN must be a string',
    };
  }

  const normalized = iban.replace(/\s+/g, '').toUpperCase();
  const actualLength = normalized.length;

  if (actualLength === 0) {
    return {
      valid: false,
      countryCode: null,
      normalized: '',
      expectedLength: null,
      actualLength: 0,
      reason: 'IBAN is empty',
    };
  }

  if (!/^[A-Z]{2}/.test(normalized)) {
    return {
      valid: false,
      countryCode: null,
      normalized,
      expectedLength: null,
      actualLength,
      reason: 'IBAN must start with a 2-letter ISO 3166-1 country code',
    };
  }

  const countryCode = normalized.slice(0, 2);
  const expectedLength = Object.prototype.hasOwnProperty.call(IBAN_COUNTRY_LENGTHS, countryCode)
    ? IBAN_COUNTRY_LENGTHS[countryCode]
    : null;

  if (expectedLength === null) {
    return {
      valid: false,
      countryCode,
      normalized,
      expectedLength: null,
      actualLength,
      reason: `Unsupported or unknown IBAN country code: ${countryCode}`,
    };
  }

  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(normalized)) {
    return {
      valid: false,
      countryCode,
      normalized,
      expectedLength,
      actualLength,
      reason: 'IBAN must contain 2 country letters, 2 check digits, and alphanumeric characters only',
    };
  }

  if (actualLength !== expectedLength) {
    return {
      valid: false,
      countryCode,
      normalized,
      expectedLength,
      actualLength,
      reason: `Invalid IBAN length for ${countryCode}: expected ${expectedLength}, got ${actualLength}`,
    };
  }

  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  const remainder = computeMod97(rearranged);

  if (remainder !== 1) {
    return {
      valid: false,
      countryCode,
      normalized,
      expectedLength,
      actualLength,
      reason: 'Invalid ISO 7064 Mod-97 checksum',
    };
  }

  return {
    valid: true,
    countryCode,
    normalized,
    expectedLength,
    actualLength,
    reason: null,
  };
}

/**
 * Validates a German B2G XRechnung 3.0 Leitweg-ID (BR-DE-15) against both the
 * structural format (`^\d{2,12}-[A-Za-z0-9]{1,30}-\d{2}$`) and the KoSIT
 * ISO 7064 Mod-97-10 check digits.
 *
 * @param {string} value
 * @param {{ verifyChecksum?: boolean }} [options]
 * @returns {{
 *   valid: boolean,
 *   normalized: string,
 *   coarseRouting: string | null,
 *   fineRouting: string | null,
 *   checkDigits: string | null,
 *   reason: string | null
 * }}
 */
export function validateLeitwegId(value, options = {}) {
  const verifyChecksum = options.verifyChecksum !== false;

  if (typeof value !== 'string') {
    return {
      valid: false,
      normalized: '',
      coarseRouting: null,
      fineRouting: null,
      checkDigits: null,
      reason: 'Leitweg-ID must be a string',
    };
  }

  const normalized = value.trim().toUpperCase();

  if (normalized.length === 0) {
    return {
      valid: false,
      normalized: '',
      coarseRouting: null,
      fineRouting: null,
      checkDigits: null,
      reason: 'Leitweg-ID is empty',
    };
  }

  const match = LEITWEG_REGEX.exec(normalized);
  if (!match) {
    return {
      valid: false,
      normalized,
      coarseRouting: null,
      fineRouting: null,
      checkDigits: null,
      reason: 'Leitweg-ID must match ^\\d{2,12}-[A-Za-z0-9]{1,30}-\\d{2}$ (BR-DE-15)',
    };
  }

  const [, coarseRouting, fineRouting, checkDigits] = match;

  if (verifyChecksum) {
    const expectedCheckDigits = computeLeitwegCheckDigits(coarseRouting, fineRouting);
    if (checkDigits !== expectedCheckDigits) {
      return {
        valid: false,
        normalized,
        coarseRouting,
        fineRouting,
        checkDigits,
        reason: `Invalid Leitweg-ID Mod-97-10 check digits: expected ${expectedCheckDigits}, got ${checkDigits}`,
      };
    }
  }

  return {
    valid: true,
    normalized,
    coarseRouting,
    fineRouting,
    checkDigits,
    reason: null,
  };
}

/**
 * Validates a payment card / PAN digit sequence using Luhn Mod-10.
 * Rejects non-13..19 digit lengths and all-identical digit strings (e.g. 0000...).
 *
 * @param {string} digits
 * @returns {{
 *   valid: boolean,
 *   normalized: string,
 *   length: number,
 *   reason: string | null
 * }}
 */
export function validateLuhn(digits) {
  if (typeof digits !== 'string') {
    return {
      valid: false,
      normalized: '',
      length: 0,
      reason: 'Input must be a string',
    };
  }

  const normalized = digits.replace(/[\s-]+/g, '');
  const length = normalized.length;

  if (length === 0) {
    return {
      valid: false,
      normalized: '',
      length: 0,
      reason: 'Input is empty',
    };
  }

  if (!/^\d+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      length,
      reason: 'Input must contain digits only (spaces and hyphens are ignored)',
    };
  }

  if (length < 13 || length > 19) {
    return {
      valid: false,
      normalized,
      length,
      reason: `Invalid digit length: expected 13 to 19 digits, got ${length}`,
    };
  }

  if (/^(\d)\1+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      length,
      reason: 'Rejected all-identical digit sequence',
    };
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = length - 1; i >= 0; i--) {
    let digit = normalized.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  if (sum % 10 !== 0) {
    return {
      valid: false,
      normalized,
      length,
      reason: 'Invalid Luhn Mod-10 checksum',
    };
  }

  return {
    valid: true,
    normalized,
    length,
    reason: null,
  };
}

/**
 * Runs EN 16931 and German XRechnung (BR-DE-15, BR-DE-2, BG-17, BR-AE-02)
 * pre-send checks before generating or dispatching a ZUGFeRD / XRechnung invoice.
 *
 * @param {{
 *   profile?: string,
 *   leitwegId?: string,
 *   sellerIban?: string,
 *   sellerEmail?: string,
 *   taxCategory?: string,
 *   buyerVatId?: string
 * }} [input]
 * @returns {{
 *   valid: boolean,
 *   issues: Array<{ code: string, severity: 'error' | 'warning', field: string, message: string }>
 * }}
 */
export function validateEn16931PreFlight(input = {}) {
  const {
    profile = 'en16931',
    leitwegId,
    sellerIban,
    sellerEmail,
    taxCategory,
    buyerVatId,
  } = input ?? {};

  const issues = [];
  const normalizedProfile = String(profile || 'en16931').trim().toLowerCase();
  const isGermanB2g =
    normalizedProfile.includes('xrechnung') ||
    normalizedProfile === 'b2g' ||
    normalizedProfile.endsWith('-b2g');

  // BR-DE-15: Buyer Reference / Leitweg-ID (mandatory for XRechnung / German B2G)
  const hasLeitweg = typeof leitwegId === 'string' && leitwegId.trim().length > 0;
  if (isGermanB2g && !hasLeitweg) {
    issues.push({
      code: 'BR-DE-15',
      severity: 'error',
      field: 'leitwegId',
      message: 'Buyer reference / Leitweg-ID (BT-10) is mandatory for German B2G XRechnung invoices.',
    });
  } else if (hasLeitweg) {
    const leitwegResult = validateLeitwegId(leitwegId);
    if (!leitwegResult.valid) {
      issues.push({
        code: 'BR-DE-15',
        severity: 'error',
        field: 'leitwegId',
        message: `Invalid Leitweg-ID: ${leitwegResult.reason}`,
      });
    }
  }

  // BR-DE-2 / BT-43: Seller Contact email address (mandatory for XRechnung / German B2G)
  const hasEmail = typeof sellerEmail === 'string' && sellerEmail.trim().length > 0;
  if (isGermanB2g && !hasEmail) {
    issues.push({
      code: 'BR-DE-2',
      severity: 'error',
      field: 'sellerEmail',
      message: 'Seller contact email address (BG-6 / BT-43) is mandatory for German XRechnung invoices.',
    });
  } else if (hasEmail && !EMAIL_REGEX.test(sellerEmail.trim())) {
    issues.push({
      code: 'BR-DE-2',
      severity: 'error',
      field: 'sellerEmail',
      message: 'Seller contact email address (BT-43) is not a valid email format.',
    });
  }

  // BG-17 / BT-84: Credit transfer IBAN
  const hasIban = typeof sellerIban === 'string' && sellerIban.trim().length > 0;
  if (!hasIban) {
    issues.push({
      code: 'BG-17',
      severity: 'error',
      field: 'sellerIban',
      message: 'Seller payment account IBAN (BG-17 / BT-84) is required for SEPA credit transfer pre-flight.',
    });
  } else {
    const ibanResult = validateIban(sellerIban);
    if (!ibanResult.valid) {
      issues.push({
        code: 'BG-17',
        severity: 'error',
        field: 'sellerIban',
        message: `Invalid seller IBAN (BT-84): ${ibanResult.reason}`,
      });
    }
  }

  // BT-118 / BR-AE-02 / BR-IC-02: Tax category & Buyer VAT ID checks
  if (typeof taxCategory === 'string' && taxCategory.trim().length > 0) {
    const normalizedCategory = taxCategory.trim().toUpperCase();
    if (!VALID_TAX_CATEGORIES.has(normalizedCategory)) {
      issues.push({
        code: 'BT-118',
        severity: 'error',
        field: 'taxCategory',
        message: `Unsupported EN 16931 VAT category code: ${normalizedCategory}`,
      });
    } else if (normalizedCategory === 'AE') {
      const normalizedVat = typeof buyerVatId === 'string'
        ? buyerVatId.replace(/\s+/g, '').toUpperCase()
        : '';
      if (!normalizedVat) {
        issues.push({
          code: 'BR-AE-02',
          severity: 'error',
          field: 'buyerVatId',
          message: 'Buyer VAT identifier (BT-48 / USt-IdNr.) is mandatory for Reverse Charge (AE) invoices.',
        });
      } else if (!VAT_ID_REGEX.test(normalizedVat)) {
        issues.push({
          code: 'BR-AE-02',
          severity: 'error',
          field: 'buyerVatId',
          message: 'Buyer VAT identifier (BT-48) must start with a 2-letter country prefix followed by 2–12 alphanumeric characters.',
        });
      }
    } else if (normalizedCategory === 'K') {
      const normalizedVat = typeof buyerVatId === 'string'
        ? buyerVatId.replace(/\s+/g, '').toUpperCase()
        : '';
      if (!normalizedVat) {
        issues.push({
          code: 'BR-IC-02',
          severity: 'error',
          field: 'buyerVatId',
          message: 'Buyer VAT identifier (BT-48) is mandatory for Intra-Community supply (K) invoices.',
        });
      } else if (!VAT_ID_REGEX.test(normalizedVat)) {
        issues.push({
          code: 'BR-IC-02',
          severity: 'error',
          field: 'buyerVatId',
          message: 'Buyer VAT identifier (BT-48) must start with a 2-letter country prefix followed by 2–12 alphanumeric characters.',
        });
      }
    }
  }

  return {
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues,
  };
}

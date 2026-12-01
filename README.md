# iban-mod97-leitweg-validator

[![CI](https://github.com/benjaminanderson0802/iban-mod97-leitweg-validator/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminanderson0802/iban-mod97-leitweg-validator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

Zero-dependency Node 18+ ESM library and CLI (`einvoice-check`) for European **E-Rechnung** (EN 16931 / XRechnung 3.0 / ZUGFeRD 2.3) pre-send validation and PCI/PII redaction workflows:

- **ISO 13616 & ISO 7064 Mod-97 IBAN Validator** (`validateIban`) — covers all official ISO 13616 / SWIFT IBAN Registry country lengths (DE, AT, CH, FR, NL, GB, and 80+ more) with streaming Mod-97 checksum verification.
- **German B2G XRechnung 3.0 `Leitweg-ID` Validator (`BR-DE-15`)** (`validateLeitwegId`) — validates both structure (`Grobadressierung-Feinadressierung-Prüfziffer`, `^\d{2,12}-[A-Za-z0-9]{1,30}-\d{2}$`) and the official KoSIT ISO 7064 Mod-97-10 check digits.
- **Luhn Mod-10 Payment Card Validator** (`validateLuhn`) — validates 13–19 digit PAN candidates and rejects all-identical digit strings (`0000...`, `1111...`) to eliminate false positives in PII/PCI redaction pipelines.
- **EN 16931 & XRechnung Pre-Flight Checker** (`validateEn16931PreFlight`) — mirrors critical pre-send business rules (`BR-DE-15`, `BR-DE-2`, `BG-17`, `BR-AE-02`, `BR-IC-02`) before XML/PDF generation or PEPPOL dispatch.

> **Prefer a free zero-upload browser tool?**
> - **Free Browser ZUGFeRD / XRechnung & Leitweg-ID Pre-Send Validator:** https://plugins.andersonfactory.com/zugferd-leitweg-validator/
> - **Free Browser PII / Luhn / IBAN Redaction Tester:** https://plugins.andersonfactory.com/pii-redaction-tester/

---

## Installation

```bash
npm install iban-mod97-leitweg-validator
```

Or run the CLI directly from a local clone (Node 18+ required, zero runtime dependencies):

```bash
git clone https://github.com/benjaminanderson0802/iban-mod97-leitweg-validator.git
cd iban-mod97-leitweg-validator
node ./bin/einvoice-check.js --help
```

---

## Programmatic Usage (ESM + TypeScript)

```js
import {
  validateIban,
  validateLeitwegId,
  validateLuhn,
  validateEn16931PreFlight,
} from 'iban-mod97-leitweg-validator';

// 1. ISO 13616 + ISO 7064 Mod-97 IBAN check
const iban = validateIban('DE89 3704 0044 0532 0130 00');
// {
//   valid: true,
//   countryCode: 'DE',
//   normalized: 'DE89370400440532013000',
//   expectedLength: 22,
//   actualLength: 22,
//   reason: null
// }

// 2. German B2G XRechnung 3.0 Leitweg-ID (BR-DE-15 + KoSIT Mod-97-10)
const leitweg = validateLeitwegId('04011000-1234512345-06');
// {
//   valid: true,
//   normalized: '04011000-1234512345-06',
//   coarseRouting: '04011000',
//   fineRouting: '1234512345',
//   checkDigits: '06',
//   reason: null
// }

// 3. Luhn Mod-10 check for PCI/PII redaction
const card = validateLuhn('4532 0151 1283 0366');
// { valid: true, normalized: '4532015112830366', length: 16, reason: null }

// 4. EN 16931 / German XRechnung pre-send checks
const preflight = validateEn16931PreFlight({
  profile: 'xrechnung',
  leitwegId: '04011000-1234512345-06',
  sellerIban: 'DE89 3704 0044 0532 0130 00',
  sellerEmail: 'rechnungen@example.de',
  taxCategory: 'AE',
  buyerVatId: 'DE123456789',
});
// { valid: true, issues: [] }
```

---

## CLI Usage (`einvoice-check`)

Exit code `0` means valid; exit code `1` means invalid or usage error. Pass `--json` for machine-readable output in CI/CD pipelines.

```bash
# Validate an IBAN (DE, AT, CH, FR, NL, GB, etc.)
einvoice-check --iban "DE89 3704 0044 0532 0130 00"
einvoice-check --iban "DE89 3704 0044 0532 0130 00" --json

# Validate a German B2G Leitweg-ID (XRechnung BR-DE-15)
einvoice-check --leitweg "04011000-1234512345-06" --json

# Validate a payment card number with Luhn Mod-10
einvoice-check --luhn "4532015112830366" --json

# Run EN 16931 / XRechnung pre-flight validation
einvoice-check --preflight \
  --profile xrechnung \
  --leitweg "04011000-1234512345-06" \
  --iban "DE89 3704 0044 0532 0130 00" \
  --email "billing@example.de" \
  --tax-category AE \
  --buyer-vat "DE123456789" \
  --json
```

---

## EN 16931 & German XRechnung Rules Covered

| Rule / Term | Field | DACH / EN 16931 Context |
| --- | --- | --- |
| **`BR-DE-15`** (`BT-10`) | `leitwegId` | Mandatory German B2G buyer reference (*Leitweg-ID*): `Grobadressierung` (2–12 digits), `Feinadressierung` (1–30 alphanumeric), `Prüfziffer` (2 digits, ISO 7064 Mod-97-10). |
| **`BR-DE-2`** (`BG-6` / `BT-43`) | `sellerEmail` | Mandatory seller contact email (*Ansprechpartner E-Mail*) for German XRechnung invoices. |
| **`BG-17`** (`BT-84`) | `sellerIban` | SEPA credit transfer payment account IBAN verified with ISO 13616 length and ISO 7064 Mod-97 checksum. |
| **`BR-AE-02`** (`BT-48`) | `buyerVatId` | Mandatory buyer VAT ID (*USt-IdNr.*) when `taxCategory` is `AE` (*Steuerschuldnerschaft des Leistungsempfängers* / Reverse Charge). |
| **`BR-IC-02`** (`BT-48`) | `buyerVatId` | Mandatory buyer VAT ID (*USt-IdNr.*) when `taxCategory` is `K` (*Innergemeinschaftliche Lieferung* / Intra-Community supply). |

---

## API Reference

- `validateIban(iban)` → `{ valid, countryCode, normalized, expectedLength, actualLength, reason }`
- `validateLeitwegId(value, { verifyChecksum = true }?)` → `{ valid, normalized, coarseRouting, fineRouting, checkDigits, reason }`
- `validateLuhn(digits)` → `{ valid, normalized, length, reason }`
- `validateEn16931PreFlight({ profile, leitwegId, sellerIban, sellerEmail, taxCategory, buyerVatId })` → `{ valid, issues }`
- `computeMod97(alphanumeric)` → `number`
- `computeLeitwegCheckDigits(coarseRouting, fineRouting)` → `string`
- `IBAN_COUNTRY_LENGTHS` → Frozen map of ISO 13616 / SWIFT IBAN country lengths

---

## Related Tools & Production E-Rechnung Plugins

Built and maintained by **Anderson Factory** for European e-invoicing and compliance workflows:

- **Free Browser ZUGFeRD / XRechnung & Leitweg-ID Validator:** https://plugins.andersonfactory.com/zugferd-leitweg-validator/
- **Shopware 6 CleanFactur — ZUGFeRD 2.3 & XRechnung 3.0 Plugin (English):** https://plugins.andersonfactory.com/cleanfactur-shopware/
- **Shopware 6 E-Rechnung (ZUGFeRD & XRechnung) — Deutsch:** https://plugins.andersonfactory.com/de/shopware-6-erechnung-zugferd-xrechnung/
- **Free Browser PII / Luhn / IBAN Redaction Tester:** https://plugins.andersonfactory.com/pii-redaction-tester/

---

## Testing

```bash
node --test
```

## License

MIT © 2026 Anderson Factory / Anderson Education LLC. See [LICENSE](./LICENSE).

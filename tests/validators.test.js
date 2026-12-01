import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  IBAN_COUNTRY_LENGTHS,
  computeLeitwegCheckDigits,
  validateEn16931PreFlight,
  validateIban,
  validateLeitwegId,
  validateLuhn,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, '../bin/einvoice-check.js');

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8',
  });
}

test('IBAN_COUNTRY_LENGTHS includes at least all 74 classic ISO 13616 countries', () => {
  assert.ok(Object.keys(IBAN_COUNTRY_LENGTHS).length >= 74);
  assert.equal(IBAN_COUNTRY_LENGTHS.DE, 22);
  assert.equal(IBAN_COUNTRY_LENGTHS.AT, 20);
  assert.equal(IBAN_COUNTRY_LENGTHS.CH, 21);
  assert.equal(IBAN_COUNTRY_LENGTHS.FR, 27);
  assert.equal(IBAN_COUNTRY_LENGTHS.NL, 18);
  assert.equal(IBAN_COUNTRY_LENGTHS.GB, 22);
});

test('validateIban accepts valid IBANs across DE, AT, CH, FR, NL, GB', () => {
  const validIbans = [
    ['DE89 3704 0044 0532 0130 00', 'DE', 22],
    ['AT61 1904 3002 3457 3201', 'AT', 20],
    ['CH93 0076 2011 6238 5295 7', 'CH', 21],
    ['FR76 3000 6000 0112 3456 7890 189', 'FR', 27],
    ['NL91 ABNA 0417 1643 00', 'NL', 18],
    ['gb29 nwbk 6016 1331 9268 19', 'GB', 22],
  ];

  for (const [iban, expectedCountry, expectedLength] of validIbans) {
    const res = validateIban(iban);
    assert.equal(res.valid, true, `Expected ${iban} to be valid: ${res.reason}`);
    assert.equal(res.countryCode, expectedCountry);
    assert.equal(res.expectedLength, expectedLength);
    assert.equal(res.actualLength, expectedLength);
    assert.equal(res.normalized, iban.replace(/\s+/g, '').toUpperCase());
    assert.equal(res.reason, null);
  }
});

test('validateIban rejects wrong country length, bad Mod-97 checksum, unknown country, and malformed inputs', () => {
  // Wrong length for DE (21 instead of 22)
  const badLen = validateIban('DE89 3704 0044 0532 0130 0');
  assert.equal(badLen.valid, false);
  assert.equal(badLen.countryCode, 'DE');
  assert.equal(badLen.expectedLength, 22);
  assert.equal(badLen.actualLength, 21);
  assert.match(badLen.reason, /expected 22, got 21/i);

  // Bad Mod-97 checksum
  const badMod = validateIban('DE89 3704 0044 0532 0130 01');
  assert.equal(badMod.valid, false);
  assert.equal(badMod.countryCode, 'DE');
  assert.match(badMod.reason, /Mod-97/i);

  // Unknown country code
  const unknownCountry = validateIban('ZZ99 1234 5678 9012 3456');
  assert.equal(unknownCountry.valid, false);
  assert.equal(unknownCountry.countryCode, 'ZZ');
  assert.equal(unknownCountry.expectedLength, null);
  assert.match(unknownCountry.reason, /country code/i);

  // Empty & non-string
  assert.equal(validateIban('').valid, false);
  assert.equal(validateIban('   ').valid, false);
  assert.equal(validateIban(null).valid, false);

  // Invalid characters
  const badChars = validateIban('DE89 3704 0044 0532 0130 @!');
  assert.equal(badChars.valid, false);
});

test('validateLeitwegId validates official German B2G BR-DE-15 Leitweg-IDs', () => {
  const bremen = validateLeitwegId('04011000-1234512345-06');
  assert.deepEqual(bremen, {
    valid: true,
    normalized: '04011000-1234512345-06',
    coarseRouting: '04011000',
    fineRouting: '1234512345',
    checkDigits: '06',
    reason: null,
  });

  // Alphanumeric fine routing with verified KoSIT Mod-97-10 check digits
  const expectedPz = computeLeitwegCheckDigits('991', 'ABC123DEF');
  const alphaId = `991-abc123def-${expectedPz}`;
  const alphaRes = validateLeitwegId(alphaId);
  assert.equal(alphaRes.valid, true);
  assert.equal(alphaRes.normalized, `991-ABC123DEF-${expectedPz}`);
  assert.equal(alphaRes.coarseRouting, '991');
  assert.equal(alphaRes.fineRouting, 'ABC123DEF');
  assert.equal(alphaRes.checkDigits, expectedPz);
});

test('validateLeitwegId rejects malformed structures and bad Mod-97-10 check digits', () => {
  // Wrong checksum
  const badCheck = validateLeitwegId('04011000-1234512345-99');
  assert.equal(badCheck.valid, false);
  assert.equal(badCheck.coarseRouting, '04011000');
  assert.equal(badCheck.fineRouting, '1234512345');
  assert.equal(badCheck.checkDigits, '99');
  assert.match(badCheck.reason, /check digits/i);

  // Regex-only mode option
  const regexOnly = validateLeitwegId('04011000-1234512345-99', { verifyChecksum: false });
  assert.equal(regexOnly.valid, true);

  // Structural failures
  assert.equal(validateLeitwegId('4-12345-06').valid, false); // coarse too short (<2 digits)
  assert.equal(validateLeitwegId('04011000--06').valid, false); // missing fine routing
  assert.equal(validateLeitwegId('04011000-12345-6').valid, false); // check digit must be 2 digits
  assert.equal(validateLeitwegId('AB12-12345-06').valid, false); // coarse must be digits
  assert.equal(validateLeitwegId('').valid, false);
  assert.equal(validateLeitwegId(undefined).valid, false);
});

test('validateLuhn validates card numbers and rejects identical digits and out-of-range lengths', () => {
  const visa = validateLuhn('4532015112830366');
  assert.equal(visa.valid, true);
  assert.equal(visa.normalized, '4532015112830366');
  assert.equal(visa.length, 16);
  assert.equal(visa.reason, null);

  const formattedAmex = validateLuhn('3782-822463-10005');
  assert.equal(formattedAmex.valid, true);
  assert.equal(formattedAmex.length, 15);

  // Bad Luhn checksum
  const badLuhn = validateLuhn('4532015112830367');
  assert.equal(badLuhn.valid, false);
  assert.match(badLuhn.reason, /Luhn/i);

  // All-identical digits rejected (even though 0000... passes Mod-10 mathematically)
  const zeros = validateLuhn('0000 0000 0000 0000');
  assert.equal(zeros.valid, false);
  assert.match(zeros.reason, /identical/i);

  const fives = validateLuhn('5555555555555555');
  assert.equal(fives.valid, false);

  // Lengths outside 13..19 rejected
  assert.equal(validateLuhn('123456789012').valid, false); // 12 digits
  assert.equal(validateLuhn('12345678901234567890').valid, false); // 20 digits

  // Non-digits & empty
  assert.equal(validateLuhn('4532ABCD12830366').valid, false);
  assert.equal(validateLuhn('').valid, false);
  assert.equal(validateLuhn(1234567890123456).valid, false);
});

test('validateEn16931PreFlight checks German B2G XRechnung rules (BR-DE-15, BR-DE-2, BG-17)', () => {
  const validB2g = validateEn16931PreFlight({
    profile: 'xrechnung',
    leitwegId: '04011000-1234512345-06',
    sellerIban: 'DE89 3704 0044 0532 0130 00',
    sellerEmail: 'rechnungen@andersonfactory.com',
    taxCategory: 'S',
  });
  assert.equal(validB2g.valid, true);
  assert.deepEqual(validB2g.issues, []);

  // Missing mandatory B2G fields
  const failingB2g = validateEn16931PreFlight({
    profile: 'xrechnung-b2g',
    leitwegId: '',
    sellerIban: 'DE89 3704 0044 0532 0130 01',
    sellerEmail: '',
  });
  assert.equal(failingB2g.valid, false);
  const codes = failingB2g.issues.map((i) => i.code);
  assert.ok(codes.includes('BR-DE-15'));
  assert.ok(codes.includes('BR-DE-2'));
  assert.ok(codes.includes('BG-17'));
});

test('validateEn16931PreFlight enforces Reverse Charge (BR-AE-02) and allows B2B ZUGFeRD without Leitweg-ID', () => {
  // Missing buyerVatId for Reverse Charge (AE)
  const missingVat = validateEn16931PreFlight({
    profile: 'zugferd-en16931',
    sellerIban: 'AT61 1904 3002 3457 3201',
    sellerEmail: 'billing@example.at',
    taxCategory: 'AE',
    buyerVatId: '',
  });
  assert.equal(missingVat.valid, false);
  assert.equal(missingVat.issues.length, 1);
  assert.equal(missingVat.issues[0].code, 'BR-AE-02');

  // Valid B2B Reverse Charge without Leitweg-ID
  const validReverseCharge = validateEn16931PreFlight({
    profile: 'zugferd-en16931',
    sellerIban: 'AT61 1904 3002 3457 3201',
    sellerEmail: 'billing@example.at',
    taxCategory: 'AE',
    buyerVatId: 'DE123456789',
  });
  assert.equal(validReverseCharge.valid, true);
  assert.deepEqual(validReverseCharge.issues, []);

  // Malformed buyerVatId on Reverse Charge and unsupported taxCategory
  const badVat = validateEn16931PreFlight({
    profile: 'en16931',
    sellerIban: 'DE89 3704 0044 0532 0130 00',
    sellerEmail: 'not-an-email',
    taxCategory: 'AE',
    buyerVatId: '12345',
  });
  assert.equal(badVat.valid, false);
  const badVatCodes = badVat.issues.map((i) => i.code);
  assert.ok(badVatCodes.includes('BR-DE-2'));
  assert.ok(badVatCodes.includes('BR-AE-02'));

  // Intra-Community supply (K) requires buyerVatId (BR-IC-02)
  const missingIcVat = validateEn16931PreFlight({
    profile: 'en16931',
    sellerIban: 'DE89 3704 0044 0532 0130 00',
    taxCategory: 'K',
  });
  assert.equal(missingIcVat.valid, false);
  assert.equal(missingIcVat.issues[0].code, 'BR-IC-02');
});

test('CLI einvoice-check handles --iban, --leitweg, --luhn, --preflight, --json, and exit codes', () => {
  // Valid IBAN -> exit 0
  const ibanOk = runCli(['--iban', 'DE89 3704 0044 0532 0130 00', '--json']);
  assert.equal(ibanOk.status, 0);
  const ibanOkJson = JSON.parse(ibanOk.stdout);
  assert.equal(ibanOkJson.valid, true);
  assert.equal(ibanOkJson.countryCode, 'DE');

  // Invalid IBAN -> exit 1
  const ibanBad = runCli(['--iban', 'DE89 3704 0044 0532 0130 01', '--json']);
  assert.equal(ibanBad.status, 1);
  const ibanBadJson = JSON.parse(ibanBad.stdout);
  assert.equal(ibanBadJson.valid, false);

  // Valid Leitweg-ID -> exit 0
  const lwOk = runCli(['--leitweg', '04011000-1234512345-06', '--json']);
  assert.equal(lwOk.status, 0);
  assert.equal(JSON.parse(lwOk.stdout).valid, true);

  // Invalid Leitweg-ID -> exit 1
  const lwBad = runCli(['--leitweg', '04011000-1234512345-99', '--json']);
  assert.equal(lwBad.status, 1);
  assert.equal(JSON.parse(lwBad.stdout).valid, false);

  // Valid Luhn -> exit 0
  const luhnOk = runCli(['--luhn', '4532015112830366', '--json']);
  assert.equal(luhnOk.status, 0);
  assert.equal(JSON.parse(luhnOk.stdout).valid, true);

  // Invalid Luhn (identical digits) -> exit 1
  const luhnBad = runCli(['--luhn', '0000000000000000', '--json']);
  assert.equal(luhnBad.status, 1);
  assert.equal(JSON.parse(luhnBad.stdout).valid, false);

  // Pre-flight valid -> exit 0
  const pfOk = runCli([
    '--preflight',
    '--profile',
    'xrechnung',
    '--leitweg',
    '04011000-1234512345-06',
    '--iban',
    'DE89 3704 0044 0532 0130 00',
    '--email',
    'invoice@example.de',
    '--tax-category',
    'AE',
    '--buyer-vat',
    'DE999999999',
    '--json',
  ]);
  assert.equal(pfOk.status, 0);
  assert.equal(JSON.parse(pfOk.stdout).valid, true);

  // Pre-flight missing buyer VAT on Reverse Charge -> exit 1
  const pfBad = runCli([
    '--preflight',
    '--profile',
    'xrechnung',
    '--leitweg',
    '04011000-1234512345-06',
    '--iban',
    'DE89 3704 0044 0532 0130 00',
    '--email',
    'invoice@example.de',
    '--tax-category',
    'AE',
    '--json',
  ]);
  assert.equal(pfBad.status, 1);
  const pfBadJson = JSON.parse(pfBad.stdout);
  assert.equal(pfBadJson.valid, false);
  assert.equal(pfBadJson.issues[0].code, 'BR-AE-02');

  // --help -> exit 0
  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /einvoice-check/);
});

test('CLI einvoice-check handles plain-text output and usage errors cleanly', () => {
  const plainValid = runCli(['--iban', 'DE89370400440532013000']);
  assert.equal(plainValid.status, 0);
  assert.match(plainValid.stdout, /VALID \(IBAN\)/);

  const noArgs = runCli(['--json']);
  assert.equal(noArgs.status, 1);
  assert.equal(JSON.parse(noArgs.stdout).valid, false);
});


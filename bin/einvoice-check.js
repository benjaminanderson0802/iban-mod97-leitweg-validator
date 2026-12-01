#!/usr/bin/env node

import {
  validateEn16931PreFlight,
  validateIban,
  validateLeitwegId,
  validateLuhn,
} from '../src/index.js';

const VERSION = '1.0.0';

function printHelp() {
  console.log(`einvoice-check v${VERSION}
Zero-dependency ISO 13616/7064 Mod-97 IBAN, German XRechnung Leitweg-ID (BR-DE-15),
Luhn Mod-10 & EN 16931 pre-send validator.

Usage:
  einvoice-check --iban "DE89 3704 0044 0532 0130 00" [--json]
  einvoice-check --leitweg "04011000-1234512345-06" [--json]
  einvoice-check --luhn "4532015112830366" [--json]
  einvoice-check --preflight --profile xrechnung --leitweg <id> --iban <iban> --email <email> [--tax-category AE --buyer-vat <vat>] [--json]

Options:
  --iban <value>          Validate IBAN (ISO 13616 + ISO 7064 Mod-97)
  --leitweg <value>       Validate German B2G Leitweg-ID (XRechnung BR-DE-15)
  --luhn <value>          Validate payment card digits (Luhn Mod-10)
  --preflight             Run EN 16931 / XRechnung pre-flight checks
  --profile <name>        EN 16931 profile (e.g. xrechnung, zugferd-en16931)
  --email <value>         Seller contact email (BR-DE-2 / BT-43) for --preflight
  --tax-category <code>   EN 16931 VAT category (e.g. S, AE, K, Z, E) for --preflight
  --buyer-vat <value>     Buyer VAT ID (BT-48) for --preflight
  --json                  Output machine-readable JSON
  -v, --version           Print version
  -h, --help              Show this help message

Exit codes:
  0  Valid
  1  Invalid or CLI usage error`);
}

function parseArgs(argv) {
  const opts = {
    iban: null,
    leitweg: null,
    luhn: null,
    preflight: false,
    profile: undefined,
    email: undefined,
    taxCategory: undefined,
    buyerVat: undefined,
    json: false,
    help: false,
    version: false,
    error: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-v':
      case '--version':
        opts.version = true;
        break;
      case '--json':
        opts.json = true;
        break;
      case '--preflight':
        opts.preflight = true;
        break;
      case '--iban':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --iban';
          return opts;
        }
        opts.iban = argv[++i];
        break;
      case '--leitweg':
      case '--leitweg-id':
        if (i + 1 >= argv.length) {
          opts.error = `Missing value for ${arg}`;
          return opts;
        }
        opts.leitweg = argv[++i];
        break;
      case '--luhn':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --luhn';
          return opts;
        }
        opts.luhn = argv[++i];
        break;
      case '--profile':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --profile';
          return opts;
        }
        opts.profile = argv[++i];
        break;
      case '--email':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --email';
          return opts;
        }
        opts.email = argv[++i];
        break;
      case '--tax-category':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --tax-category';
          return opts;
        }
        opts.taxCategory = argv[++i];
        break;
      case '--buyer-vat':
        if (i + 1 >= argv.length) {
          opts.error = 'Missing value for --buyer-vat';
          return opts;
        }
        opts.buyerVat = argv[++i];
        break;
      default:
        opts.error = `Unknown argument: ${arg}`;
        return opts;
    }
  }

  return opts;
}

function outputResult(result, asJson, label) {
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.valid) {
    console.log(`VALID (${label})`);
  } else {
    const detail = result.reason
      ? result.reason
      : Array.isArray(result.issues)
        ? result.issues.map((i) => `[${i.code}] ${i.message}`).join('; ')
        : 'Validation failed';
    console.error(`INVALID (${label}): ${detail}`);
  }
  process.exit(result.valid ? 0 : 1);
}

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  printHelp();
  process.exit(0);
}

if (args.version) {
  console.log(VERSION);
  process.exit(0);
}

if (args.error) {
  if (args.json) {
    console.log(JSON.stringify({ valid: false, error: args.error }, null, 2));
  } else {
    console.error(`Error: ${args.error}\nRun "einvoice-check --help" for usage.`);
  }
  process.exit(1);
}

if (args.preflight) {
  const result = validateEn16931PreFlight({
    profile: args.profile,
    leitwegId: args.leitweg ?? undefined,
    sellerIban: args.iban ?? undefined,
    sellerEmail: args.email,
    taxCategory: args.taxCategory,
    buyerVatId: args.buyerVat,
  });
  outputResult(result, args.json, 'EN 16931 pre-flight');
}

const checks = [];
if (args.iban !== null) checks.push(['IBAN', validateIban(args.iban)]);
if (args.leitweg !== null) checks.push(['Leitweg-ID', validateLeitwegId(args.leitweg)]);
if (args.luhn !== null) checks.push(['Luhn', validateLuhn(args.luhn)]);

if (checks.length === 0) {
  if (args.json) {
    console.log(
      JSON.stringify(
        { valid: false, error: 'No validator flag supplied (--iban, --leitweg, --luhn, or --preflight)' },
        null,
        2
      )
    );
  } else {
    console.error('Error: Specify at least one of --iban, --leitweg, --luhn, or --preflight.\nRun "einvoice-check --help" for usage.');
  }
  process.exit(1);
}

if (checks.length === 1) {
  const [label, result] = checks[0];
  outputResult(result, args.json, label);
}

const combined = {
  valid: checks.every(([, r]) => r.valid),
  results: Object.fromEntries(checks.map(([label, r]) => [label.toLowerCase(), r])),
};

if (args.json) {
  console.log(JSON.stringify(combined, null, 2));
} else {
  for (const [label, result] of checks) {
    if (result.valid) {
      console.log(`VALID (${label})`);
    } else {
      console.error(`INVALID (${label}): ${result.reason}`);
    }
  }
}

process.exit(combined.valid ? 0 : 1);

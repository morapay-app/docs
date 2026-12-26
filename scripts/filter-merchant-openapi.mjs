#!/usr/bin/env node
/**
 * Drop merchant-hidden v2 routes from the bundled OpenAPI document.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(here, "..", "openapi", "v2.openapi.json");

const HIDDEN_PREFIXES = [
  "/v2/admin",
  "/v2/batches",
  "/v2/claims",
  "/v2/requests",
  "/v2/plans",
  "/v2/subscriptions",
  "/v2/public/claims/",
  "/v2/public/plans/",
  "/v2/public/subscriptions/",
];

/** Not for API keys: dashboard-only, or used by our own apps. */
const HIDDEN_OPERATIONS = new Set([
  "put /v2/crypto-collections/settings",
  "post /v2/keys",
  "patch /v2/keys/{id}",
  "delete /v2/keys/{id}",
  "post /v2/webhooks",
  "delete /v2/webhooks/{id}",
  "get /v2/accounts",
  "patch /v2/accounts",
  "post /v2/gas/{id}/topup",
  "get /v2/search",
  "get /v2/openapi.json",
  "post /v2/public/contacts",
  "get /v2/public/gas",
  "post /v2/public/gas",
  "post /v2/public/gas/{id}/release",
  "get /v2/public/wallets/{id}",
  "get /v2/public/businesses/{id}",
  "get /v2/public/orders/{id}",
  "post /v2/public/orders/{id}/cancel",
  "get /v2/public/stellar/usdc-recovery",
  "post /v2/public/stellar/usdc-recovery/transaction",
]);

/** Sidebar groups, in order: Core tag to display name. */
const TAG_NAMES = [
  ["links", "Payment links"],
  ["merchant_products", "Products"],
  ["checkouts", "Checkouts"],
  ["payments", "Checkouts"],
  ["public", "Checkouts"],
  ["quotes", "Quotes and rates"],
  ["rates", "Quotes and rates"],
  ["limits", "Quotes and rates"],
  ["buys", "Buys"],
  ["sells", "Sells"],
  ["transfers", "Fiat transfers"],
  ["payouts", "Payouts"],
  ["recipients", "Recipients"],
  ["banks", "Recipients"],
  ["schedules", "Payout schedules"],
  ["crypto-collections", "Crypto collections"],
  ["crypto-payouts", "Crypto payouts"],
  ["swaps", "Swaps"],
  ["bridges", "Bridges"],
  ["merchant_wallets", "Bridges"],
  ["merchant_transactions", "Transactions"],
  ["merchant_settlements", "Settlements"],
  ["merchant_exports", "Exports"],
  ["merchant_customers", "Customers"],
  ["merchant_webhooks", "Webhooks"],
  ["merchant_deliveries", "Webhooks"],
  ["compliance", "Identity verification"],
  ["phone", "Phone verification"],
  ["stellar", "Stellar USDC recovery"],
  ["merchant_keys", "API keys"],
  ["merchant_logs", "API keys"],
  ["system", "System"],
];

const UNSIGNED = (route) => route.startsWith("/v2/public/") || route === "/v2/health" || route === "/v2/rates";

const doc = JSON.parse(readFileSync(target, "utf8"));

const paths = {};
for (const [route, value] of Object.entries(doc.paths ?? {})) {
  if (HIDDEN_PREFIXES.some((p) => route === p || route.startsWith(p))) continue;
  for (const method of Object.keys(value)) {
    if (HIDDEN_OPERATIONS.has(`${method} ${route}`)) delete value[method];
  }
  if (Object.keys(value).length) paths[route] = value;
}

const names = new Map(TAG_NAMES);
const order = [...new Set(names.values())];
const rank = (value) => Math.min(...Object.values(value).map((op) => order.indexOf(op.tags?.[0])));
for (const [route, value] of Object.entries(paths)) {
  for (const op of Object.values(value)) {
    const tag = op.tags?.[0];
    if (order.includes(tag)) continue;
    if (!names.has(tag)) throw new Error(`Add a display name for tag "${tag}" (${route})`);
    op.tags = [names.get(tag)];
    op.security = UNSIGNED(route) ? [] : [{ key: [], timestamp: [], signature: [] }];
  }
}
doc.paths = Object.fromEntries(Object.entries(paths).sort(([, a], [, b]) => rank(a) - rank(b)));
doc.tags = order.map((name) => ({ name }));

const header = (name, description) => ({ type: "apiKey", in: "header", name, description });
doc.components.securitySchemes = {
  key: header("Morapay-Key", "Your public key."),
  timestamp: header("Morapay-Timestamp", "Unix seconds."),
  signature: header("Morapay-Signature", "v1= and the hex signature. See Authentication."),
};
doc.info.description = "Payments, ramp, payouts and crypto. Amounts are decimal strings.";

doc.servers = [
  {
    url: "https://api.morapay.io",
    description: "Production API",
  },
];

let serialized = JSON.stringify(doc, null, 2);
serialized = serialized.replaceAll("https://api.example.com/webhooks/morapay", "https://yourshop.com/webhooks/morapay");
serialized = serialized.replaceAll("https://hooks.merchant.test/morapay", "https://yourshop.com/webhooks/morapay");

writeFileSync(target, `${serialized}\n`);
console.log(`Filtered OpenAPI → ${Object.keys(paths).length} paths`);
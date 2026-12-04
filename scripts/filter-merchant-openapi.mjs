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

const HIDDEN_TAGS = new Set([
  "admin",
  "batches",
  "merchant_claims",
  "merchant_plans",
  "merchant_subscriptions",
  "requests",
  "claims",
]);

/** Operations Core serves that api.morapay.io does not relay. */
const HIDDEN_OPERATIONS = new Set(["put /v2/crypto-collections/settings"]);

const doc = JSON.parse(readFileSync(target, "utf8"));

const paths = {};
for (const [route, value] of Object.entries(doc.paths ?? {})) {
  if (HIDDEN_PREFIXES.some((p) => route === p || route.startsWith(p))) continue;
  for (const method of Object.keys(value)) {
    if (HIDDEN_OPERATIONS.has(`${method} ${route}`)) delete value[method];
  }
  paths[route] = value;
}
doc.paths = paths;

if (Array.isArray(doc.tags)) {
  doc.tags = doc.tags.filter((t) => !HIDDEN_TAGS.has(t.name));
}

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
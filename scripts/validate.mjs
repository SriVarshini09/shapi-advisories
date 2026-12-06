// Validates every advisory: the JSON Schema, plus the rules a schema cannot express.
//   npm run validate
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(root, "schema/advisory.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

// advisories/ is what SHAPI matches. advisories/pending/ holds researched advisories that wait for a
// matcher feature (see its README); they follow the same rules, and ids are unique across both.
const folders = ["advisories", "advisories/pending"];
const errors = [];
const ids = new Map();
const counts = {};
for (const folder of folders) {
  const dir = path.join(root, folder);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  counts[folder] = files.length;
  for (const file of files) checkFile(dir, `${folder}/${file}`, file);
}

function checkFile(dir, where, file) {
  let advisory;
  try {
    advisory = JSON.parse(readFileSync(path.join(dir, file), "utf8"));
  } catch (err) {
    errors.push(`${where}: not valid JSON (${err.message})`);
    return;
  }
  if (!validate(advisory)) {
    for (const e of validate.errors) errors.push(`${where}: ${e.instancePath || "/"} ${e.message}`);
    return;
  }
  if (`${advisory.id}.json` !== file) errors.push(`${where}: file name must be "${advisory.id}.json"`);
  if (ids.has(advisory.id)) errors.push(`${where}: id "${advisory.id}" is also used by ${ids.get(advisory.id)}`);
  ids.set(advisory.id, where);
  if (advisory.firstObserved && advisory.firstObserved > advisory.effectiveDate && !advisory.evidence) {
    errors.push(`${where}: firstObserved (${advisory.firstObserved}) is after effectiveDate (${advisory.effectiveDate})`);
  }
  for (const url of advisory.sources) if (!url.startsWith("https://")) errors.push(`${where}: source must be https: ${url}`);
  if (advisory.status === "verified" && advisory.sources.length < 1) errors.push(`${where}: a verified advisory needs at least one source`);
  if (advisory.publisher?.type === "community") for (const problem of communityProblems(advisory)) errors.push(`${where}: ${problem}`);
}

// A community advisory (filed with the "Report an API change" form) may be verified only when the promotion rule holds
// and someone other than its author checked it. SHAPI's own copy also waits for a reviewed verifier bundle, which this
// public repository can't see (YC packages/core/src/community.ts, communityPublishable).
function communityProblems(advisory) {
  if (advisory.status !== "verified") return [];
  const problems = [];
  const provenance = advisory.provenance ?? [];
  if (!provenance.length) problems.push("a verified community advisory needs provenance (a source fetched with the quote that backs it)");
  const sites = new Set(provenance.map((p) => new URL(p.url).hostname.replace(/^www\./, "")));
  if (provenance.length && sites.size < 2 && !advisory.evidence) problems.push("a verified community advisory needs a second source on another site, or evidence that SHAPI saw the change");
  const author = advisory.publisher.name?.toLowerCase();
  const reviewers = (advisory.verifiedBy ?? []).filter((r) => r !== "promotion-check" && r.toLowerCase() !== author);
  if (!reviewers.length) problems.push("a verified community advisory needs verifiedBy with a reviewer who is not its author");
  return problems;
}

if (errors.length) {
  console.error(`${errors.length} problem${errors.length === 1 ? "" : "s"}:\n${errors.map((e) => `  ${e}`).join("\n")}`);
  process.exit(1);
}
console.log(`${counts.advisories} advisories valid, ${counts["advisories/pending"]} pending`);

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
// matcher feature (see its README); advisories/community/ holds community advisories (from the "Report an API change"
// form). They all follow the same rules, and ids are unique across them.
const folders = ["advisories", "advisories/pending", "advisories/community"];
// The logins that may review a community advisory. Empty until the maintainers fill it in.
const maintainers = new Set(JSON.parse(readFileSync(path.join(root, "community/maintainers.json"), "utf8")).maintainers.map((m) => m.toLowerCase()));
const errors = [];
const ids = new Map();
const counts = {};
for (const folder of folders) {
  const dir = path.join(root, folder);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  counts[folder] = files.length;
  for (const file of files) checkFile(dir, `${folder}/${file}`, file, folder === "advisories/community");
}

function checkFile(dir, where, file, inCommunity) {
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
  const community = inCommunity || advisory.publisher?.type === "community";
  if (community) for (const problem of communityProblems(advisory, inCommunity)) errors.push(`${where}: ${problem}`);
}

// A community advisory (filed with the "Report an API change" form) lives in advisories/community/ and names its author.
// It may be verified only when it has two sources on different sites and a maintainer from community/maintainers.json
// who isn't its author checked it. Nothing it says about itself counts: its own `evidence` isn't a witness. SHAPI's own
// copy also waits for a reviewed verifier bundle, which this public repository can't see (YC
// packages/core/src/community.ts, communityPublishable).
function communityProblems(advisory, inCommunity) {
  const problems = [];
  if (!inCommunity) problems.push("a community advisory belongs in advisories/community/");
  const author = advisory.publisher?.type === "community" ? advisory.publisher.name?.trim().toLowerCase() : undefined;
  if (!author) problems.push('a community advisory needs publisher: { "type": "community", "name": "<the reporter\'s login>" }');
  if (advisory.status !== "verified") return problems;
  const provenance = advisory.provenance ?? [];
  if (!provenance.length) problems.push("a verified community advisory needs provenance (a source fetched with the quote that backs it)");
  const sites = new Set(provenance.map((p) => new URL(p.url).hostname.replace(/^www\./, "")));
  if (provenance.length && sites.size < 2) problems.push("a verified community advisory needs a second source on another site (its own evidence doesn't count)");
  const reviewers = (advisory.verifiedBy ?? []).map((r) => r.toLowerCase()).filter((r) => maintainers.has(r) && r !== author);
  if (!reviewers.length) problems.push("a verified community advisory needs verifiedBy with a maintainer (community/maintainers.json) who is not its author");
  return problems;
}

if (errors.length) {
  console.error(`${errors.length} problem${errors.length === 1 ? "" : "s"}:\n${errors.map((e) => `  ${e}`).join("\n")}`);
  process.exit(1);
}
console.log(`${counts.advisories} advisories valid, ${counts["advisories/pending"]} pending, ${counts["advisories/community"]} community`);

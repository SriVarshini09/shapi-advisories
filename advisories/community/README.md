# Community advisories

Advisories reported through the **Report an API change** form go here, as `<id>.json`. A maintainer makes the draft with `shapi advisory-draft <issue> --author <login>` and opens the pull request.

`npm run validate` checks that each one:

- names its author in `publisher: { "type": "community", "name": "<login>" }`;
- if it is `verified`, has provenance from two different sites.

A community advisory anywhere else is refused. SHAPI publishes it to its users only after a SHAPI maintainer, not its author, has reviewed this exact version and its verifier bundle. That review is recorded on SHAPI's side, not in the file: `verifiedBy` here is for display and isn't trusted.

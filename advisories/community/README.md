# Community advisories

Advisories reported through the **Report an API change** form go here, as `<id>.json`. A maintainer makes the draft with `shapi advisory-draft <issue> --author <login>` and opens the pull request.

`npm run validate` checks that each one:

- names its author in `publisher: { "type": "community", "name": "<login>" }`;
- if it is `verified`, has provenance from two different sites, and `verifiedBy` names a maintainer from `community/maintainers.json` who isn't the author.

A community advisory anywhere else is refused. SHAPI publishes it to its users only after its own checks, including a reviewed verifier bundle.

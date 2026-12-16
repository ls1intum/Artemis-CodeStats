# Artemis CodeStats

Migration reports for the [Artemis learning platform](https://github.com/ls1intum/Artemis) client.

**[Open the dashboard](https://ls1intum.github.io/Artemis-CodeStats/)** ·
[UI methodology](docs/migration-dashboard.md) ·
[OpenAPI methodology](docs/openapi-dashboard.md)

## OpenAPI migration

The dashboard opens at [OpenAPI migration](https://ls1intum.github.io/Artemis-CodeStats/#/openapi).
Select a server module and a revision, then choose the question you need to answer.

- **How far along are we?** The opening percentage counts matched web endpoints
  with generated calls and no detected handwritten calls. Mixed endpoints stay
  in the backlog. Follow the links to inspect the denominator and possible matches.
- **Which modules need attention?** [Compare modules](https://ls1intum.github.io/Artemis-CodeStats/#/openapi?view=modules)
  by generated share, handwritten backlog, net change and available replacements.
  The overview map opens the same burndown for any module.
- **Who helped?** [Contributors](https://ls1intum.github.io/Artemis-CodeStats/#/openapi?view=contributors)
  connects switches and newly available methods to source changes and co-authors.
  The selection follows the burndown period and server owner.
- **How much work remains?** The burndown shows operations with handwritten production
  calls. Compare any two compatible snapshots. The dashed line follows the original
  set, while the solid line includes incoming work. Inspect the routes behind each
  outcome, including lost evidence, transfers and potential regressions.
- **What counts?** In **Scope & sources**, compare observed web operations with the
  full server inventory. Inspect uncertain routes and unresolved traces. Follow
  consumers to shared HTTP lines by client area, independent of server ownership.
- **Where can we make a change?** [Next steps](https://ls1intum.github.io/Artemis-CodeStats/#/openapi?view=next)
  groups handwritten calls by client file or server package. Compare generated
  candidates with the HTTP source, inspect the actual Gradle scan, share a filtered
  queue or download its source links as JSON. [Callers](https://ls1intum.github.io/Artemis-CodeStats/#/openapi?view=callers&caller=unresolved)
  separates ambiguous branches, URL builders and other gaps for review.

Retained snapshots are stored in `public/openapi/`; the manifest identifies their Artemis
revisions and analyzer versions. See the [OpenAPI methodology](docs/openapi-dashboard.md) for
measurement definitions, pinned source expectations, limitations and reproduction instructions.
Optional exceptions, verification, enforcement and web-relevance records are configured in
`report/openapi/evidence.json` (or `--evidence <file>`). Missing or stale evidence cannot
establish runtime migration or protection.

## Archived migrations

[UI modernization](https://ls1intum.github.io/Artemis-CodeStats/#/ui) preserves 1,156 snapshots through
[991ef0a5](https://github.com/ls1intum/Artemis/commit/991ef0a53584da6d20d4984434be29d063957188).
All 1,067 tracked units in that snapshot were free of the three tracked legacy dependencies.
Stylesheet findings, historical comparisons, contributors and module details remain available.
Old root links with UI filters redirect to the archive. Signals/decoratorless and DTO history
remain in the same archive menu.

## Develop and verify

Requires Node 24, npm and a JDK 17+ for report tests/collection. The UI reads committed report
artifacts; local viewing needs no Artemis server, generator checkout or GitHub token.

```sh
npm ci
npm run dev
npm run lint && npm run format:check && npm run typecheck:report
npm test
npm run build
npx playwright install chromium firefox
npm run test:e2e -- --workers=2
```

`npm run test:e2e` serves the production build at `http://127.0.0.1:4173/Artemis-CodeStats/`.

To include the committed-source acceptance audit, initialize the Artemis submodule with
`git submodule update --init artemis` and run `OPENAPI_AUDIT_REPO=artemis npm test`.
Without that variable, the audit is skipped.

## Refresh OpenAPI evidence

```sh
git submodule update --init artemis
artemis_revision=$(git rev-parse HEAD:artemis)
npm run report:openapi -- --ref "$artemis_revision"
npm run report:openapi:verify
```

The collector reads committed Artemis trees with `git archive`. Input fingerprints
invalidate stale results. Use `--rebuild` for fresh extraction or `--output` for isolated
experiments. The [hourly workflow](https://github.com/ls1intum/Artemis-CodeStats/actions/workflows/daily-report.yml)
checks `origin/develop`, validates OpenAPI history and reproduces the new snapshot
before publication. Failure preserves the previous pin and report. See the
[collection instructions](docs/openapi-dashboard.md#collection-and-reproduction).

Built with React, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Router, Recharts and Zod.
The report pipeline uses the TypeScript and Angular compilers.

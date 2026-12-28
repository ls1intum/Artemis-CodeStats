# OpenAPI dashboard methodology

The OpenAPI migration dashboard shows specification coverage, generated transport, production
adoption and remaining work across all discovered Artemis modules. These measurements are
independent: available generated code or passing compilation does not establish runtime migration.

## Using the dashboard

Open `/#/openapi`, or `/Artemis-CodeStats/#/openapi` in the deployed site. Local viewing reads
committed JSON from `public/openapi/`; it needs no Artemis server, generator checkout or GitHub token.

The views cover overview metrics, scope and source analysis, sortable modules, endpoint details, callers, next steps and
evidence. Module, view, operation and snapshot selections are URL-backed, for example:

```text
/#/openapi?module=globalsearch&view=endpoints&operation=GET%20%2Fapi%2Fsearch
```

Module filters follow **server ownership**, retaining callers from other client areas. Shared
unassigned callers remain visible as uncertainty rather than being added to a module's attributed
counts. Source links use the recorded input revision and line. Invalid filters or artifacts offer
recovery controls instead of displaying misleading totals.

**Web client progress** divides endpoints with generated calls and no matched handwritten
calls by all endpoints with a matched production web call. Count each method and path once.
Mixed use stays in the handwritten group. The adjacent links open the exact endpoint sets,
including those outside the denominator. The share is unavailable if the relevant counts
are unavailable or there are no matched endpoints. Changes to static matching or new
feature work can move the share even when nobody switched a caller. Runtime adoption
and protection still require separate evidence.

**Scope & sources** compares operation coverage with production call sites.
**Modules** lets you sort the backlog by owner. **Next steps** contains both a single
recommended action per handwritten endpoint and broader evidence records. The latter can
overlap. Shared limitations still constrain module readiness. **Evidence** gives the
measurement reasons, percentage eligibility and provenance.

### Comparing modules

The overview groups server owners with measured, matched callers into generated only,
both types and handwritten only. Both types includes a single mixed endpoint or
different endpoints using different transports. Select a group to filter **Modules**.
The map uses the same matched endpoint denominator as the headline. For example, a
module showing 3 / 3 can still have other server endpoints without any matched caller.
No matched scope includes areas without owned routes, measurements or confirmed usage.
Use **No match** to inspect specific endpoints. Unknowns never turn into verified
completion. The detailed table keeps missing contracts and source call counts distinct.

**Change** compares the number of endpoints with handwritten calls at the two ends of
the burndown period. A negative value can reflect a rename, deletion or a changed
binding. A dash means that the same baseline or count is unavailable in this module.
**Switchable** requires resolved ownership, a matching contract and a generated method.
Select the count to inspect the candidates. Names link to the latest credited switch
observed in that window. All dates in comparisons are UTC observation dates.

### Recognizing contributors

[Contributor collection](../report/openapi/recognition.ts) compares consecutive snapshots
with the same repository, analyzer version and module mapping. It pairs an unchanged
method, path and resolved owner with a prior handwritten production request. It records
two kinds of events separately.

- A **switch** requires a generated caller and no confirmed handwritten calls at the end.
  A mixed endpoint can switch. Losing a route, moving it to a new owner or adding a new
  generated-only route earns no switch.
- An **enablement** requires a previously missing generated method becoming available
  with a present contract. One generation run can publish methods across modules.
  The same endpoint may later switch or switch in the same interval. Never add these
  two series to compute progress.

The collector follows the first-parent path between observations, up to 100 commits.
It inspects the final client invocation on both sides of a switch, or the generated
method declaration for an enablement. Only one commit may have touched the relevant
files. That commit must have one parent, and a zero-context Git diff must also cover at
least one corresponding line. An ambiguous change stays visible without a name. The
collector reads author and co-author names, drops email addresses and known bot names,
and shows the group together. Distinct people with identical Git display names can
coincide. A person's count includes shared changes. Each event counts only once in the
totals. These observations cannot measure work hours, responsibility for design or
reviews, or contributions outside the recorded interval.

The manifest binds each group to two snapshot digests. Verification rebuilds the
groups from retained evidence and Git history. Comparisons require adjacent matching
digests inside the selected window. Repeated switches count again after a return to
handwritten use. The comparison window is shared by the burndown, modules and
contributors. Use a snapshot URL to reproduce a particular endpoint list.

### Choosing the population

**Scope & sources** separates the known server inventory into four disjoint groups.
An observed web operation has a resolved production caller. Declared web scope records
explicit evidence of intended use. Explicitly server-only operations need evidence too.
The remainder have unknown, unassessed or incomplete relevance. Inspect each group to
see which routes need a decision. A lack of matched callers cannot justify an exclusion.

Each bar uses the selected group size as its denominator. Contract and transport matches
can overlap. The four caller states partition the group into generated matches without
handwritten matches, mixed, handwritten without generated matches, and no confirmed
caller. These are descriptive shares of the retained evidence. Unknowns stay in the
denominator. They cannot establish exclusive adoption or relax the percentage eligibility,
verification and enforcement requirements in Evidence. An unavailable inventory has no
shares. Selecting a bar reveals the exact operations.

**Where handwritten HTTP lives** follows resolved manual production records through
the ordered source chain to the last invocation, falling back to the caller location for
direct use. Grouping by file and line measures source concentration. One consumer is one
call site regardless of wrapper depth. A line can serve multiple routes or contain more
than one expression, so its count cannot estimate edits. Client-area and server-owner
filters intersect. The replacement filter requires every matching route on a line to
have a present contract, available transport and resolved owner within that selection.
Always check other uses of shared helpers before editing.

**What remains unresolved?** first separates records with identified transport. Of the
rest, an indirect trace has source-chain evidence but no resolved transport. The final group
has neither. A callback or branching helper can contribute an uncertain trace alongside
concrete calls already counted. Each record belongs to one group. These are investigation
records and cannot be added to the number of HTTP requests or remaining edits. The
Callers view also filters independently by the number of candidate operations.

### Tracing unresolved callers

In **Callers**, select **Unresolved production**. Each record gets one review category.
For a branching function, the collector records each terminal source location and its
transport only when every terminal request resolves to one known operation. The outer
function can select one branch or invoke several. Its record stays unresolved.
For an unbound URL, a second pass can expand one private synchronous single-return method
on the same class with positional arguments. A single matching method and route produces
a suggestion linked to the helper. Runtime arguments may differ. The other categories
separate competing routes, unmatched requests, traces with no terminal call, and remaining
indirect dispatch.

Follow **possible matches** to see unique endpoints without confirmed use that have
review evidence. Unassigned callers remain shared even when a suggestion points into
a module. These optional annotations leave the primary classification, analyzer series
and readiness gates unchanged. Older snapshots have no such annotations. Their absence
cannot establish that all matches have been found.

**Source review** in **Scope & sources** explains individual patterns with links to
current evidence. Notes about a particular implementation require a matching source
file digest recorded by the collector, plus the relevant diagnostic, helper or terminal
line and route checks. A file edit drops its annotation until the source is reviewed
again. The presentation assessment note instead checks the exact handler, missing
contract and transport, application scan and handwritten use for each route. No note
changes a migration count, grants an exception or relaxes readiness. Older snapshots
may have no notes. In **Callers**, repeated unresolved traces are grouped by their
last recorded file and line. A shared callback can have many callers while the actual
requests already have bindings.

### Reading the burndown

Start with **Operations with handwritten calls**. A method and path with one or more
resolved handwritten production callers contributes one operation, even if it also has
generated callers. Switching the last handwritten caller can therefore move the line.
Adding a second caller to the same operation affects call sites only. An unresolved
call is an analysis gap, and a zero backlog alone cannot establish completion.

- Use the metric selector for distinct handwritten source lines, handwritten, generated or unresolved call sites, missing
  contracts or missing transport. The last two include known server operations with no
  evidenced web caller. Source lines are available only when the traced records reconcile with the published handwritten site count. Counts may be partial. Missing measurements produce gaps.
- Pick 7 days, 28 days or all comparable observations. The first observation inside
  the window is the baseline. Use **Compare from** to pin a specific earlier snapshot. The time axis uses UTC source commit times and ends at
  the selected snapshot. Each step represents a retained observation. The vertical
  scale fits the data by default and can start at zero for absolute context.
- **What changed** reconciles the start and end using method/path identities entering
  and leaving the backlog at each step. An operation that returns is counted again.
  Exits with generated use at the next observation are shown separately. Renames,
  scope changes, deletions and changes in static matching can also cause exits.
  Inspect the largest change through the linked source comparison, which can span
  several commits. The expandable table gives keyboard access to each snapshot.
- **Weekly changes** counts entries, exits with generated calls and all other exits
  at the observation recording each change, grouped by Monday UTC. The net equals
  entries minus both exit groups. A week can be partial. Weeks without an observation
  are omitted. Select a row to compare the preceding snapshot with the last one in
  that week. Changes within the week can cancel in the endpoint comparison.
- **What happened to the original backlog?** follows the exact set of handwritten identities in the baseline.
  At each observation the dashed line counts the intersection with the current backlog.
  At the end, every starting identity is still handwritten, shows generated use without
  a handwritten match, has lost positive evidence, moved outside the selected ownership
  scope or is absent from the known inventory. The ending backlog equals the retained
  identities plus possible regressions and other additions. Temporary exits and returns
  affect gross changes but count once here. Removed and transferred identities link to
  the starting snapshot. The other outcomes link to the end. Any unavailable backlog
  measurement suppresses this comparison.
- Comparisons stop at a repository, analyzer version or mapping change, a missing or changed snapshot digest
  or a gap in server ownership history. Earlier revisions remain selectable. A warning
  appears when the newest retained source revision is over three days old. Its date
  is independent of the last collection attempt.

**Where to start** groups the observed backlog by the next investigation. Operations
with a known contract and generated transport are candidates for client changes.
Compare parameters, headers, errors and response types before switching callers.
For a missing contract the collector reads the literal application package list in
the pinned Gradle configuration, separate from the agent group. Path exclusions
take precedence. A package matches itself and its subpackages. If all handler packages
are outside the scan, review eligibility before expanding it. For routes already
inside, inspect profiles, hidden handlers and pruning. Mixed or unknown packages,
unsupported configuration and older snapshots retain the general contract review.
These are investigation priorities. They do not prove why a route was omitted.

Filter by group and search across paths, owners, Java handlers, client files and methods.
Mixed use sorts first, then larger caller counts. The JSON download includes every
filtered result with revision and source links, including results beyond the visible
page. Share a selection with `/#/openapi?view=next&action=replace` or
`/#/openapi?view=callers&caller=helper`. Pin a snapshot for a reproducible view.

The chart metric, window and caller filter can be shared, for example
`/#/openapi?module=assessment&metric=manual&days=28` and
`/#/openapi?view=callers&caller=unbound`.

### History preparation

Before development and production builds, [the history builder](../report/openapi/prepare-history.ts)
reads one retained report at a time through the same digest, identity and schema checks
used by report verification. It writes a compact index to the ignored generated directory.
Identical module summaries and sets of operation identities share storage. The lazy OpenAPI route joins this index by
digest and checks predecessor continuity, so opening the dashboard only downloads the
selected full report. Rebuild after collecting new reports. The collector and historical
artifacts retain their original format and evidence.

## Measurement definitions

Modules are discovered from the committed server and client trees, including shared infrastructure
and client-only areas. [Module mapping](../report/openapi/module-mapping.json) defines source roots,
role overrides and optional ownership overrides with reasons; feature modules are not a fixed list.
Each discovered scope must have an operation inventory, evidenced no-REST status, or an actionable
analysis limitation. A client-only area's no-REST status does not mean its callers are migrated.

An operation is identified by **uppercase HTTP method plus normalized path**. Class/method paths
are composed; query strings and fragments are excluded. Case, trailing slashes, placeholder names,
path alternatives, handler variants and mapping conditions are preserved. Ambiguous matches are
not resolved arbitrarily.

| Measurement            | Meaning                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Specification coverage | Independent expected server operations classified as present, missing, ambiguous or unresolved in OpenAPI. The specification never defines its own denominator.                            |
| Generated transport    | Actual generated method/path implementations, with symbols and source locations. Observable services and existing GET resource helpers qualify; file counts do not establish availability. |
| Production adoption    | Actual production calls through generated or handwritten transport, including supported adapters and wrappers. Imports and unused injections do not count.                                 |
| Verification           | Separate revision-bound compilation, wire-compatibility and runtime-flow evidence.                                                                                                         |
| Enforcement            | Recorded rule enablement, scope, coverage, exclusions and exceptions. CodeStats reports enforcement; it does not implement Artemis rules.                                                  |

Generated use is `generated-detected` until complete committed-source analysis supports `generated-only`. An operation
with both generated and handwritten callers is `mixed`; available generated methods alone do not
make manual usage mixed. `no-calls` requires complete analysis and does not establish migration.

New snapshots store generated-source scan evidence once. Missing-transport assessments reference
that shared scan and retain a source anchor; the full scan remains available in endpoint details
and Evidence. When the scan is incomplete, unresolved endpoints keep one source anchor and Evidence
holds the full scan. Historical snapshots with inline scan evidence remain readable.

Unique operations and production call sites are counted separately. Several callers can share one
operation; GET and PUT on the same path are different operations. Forwarding implementations remain
chain evidence without duplicating their consumers' call-site counts. Tests, mocks, fixtures and
generated implementations are excluded from adoption. External APIs, assets and WebSockets are
classified separately.

Withheld measurements retain their reason:

- **Unknown:** required evidence is unavailable or insufficient.
- **Unassessed:** the relevant analysis has not been performed.
- **Not applicable:** evidence establishes no meaningful target in the selected scope.
- **Incomplete analysis:** known observations are partial or lower bounds; completeness is unproven.

Unavailable evidence never defaults to zero or success. An evidenced empty scope is not 0% or 100%.

### Web relevance and percentages

A detected production caller or matching explicit metadata establishes **web relevance**. Server-only
status requires supporting evidence. Finding no caller leaves web relevance unassessed.

| Percentage                   | Numerator                                                       | Denominator                                                                                                 |
| ---------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Specification coverage       | Expected operations present in OpenAPI                          | All unique expected server operations, including server-only operations                                     |
| Generated transport coverage | Expected operations with resolved generated transport           | The same independent server inventory                                                                       |
| Production adoption          | Web-relevant operations with exclusive generated production use | All established web-relevant operations, including manual, mixed and intended uses without detected callers |

Percentages require a positive, complete denominator, resolved ownership, matching available inputs
and complete relevant analysis. Ambiguous mappings, unresolved callers and unassessed web relevance
withhold the affected percentage. Unassigned callers can constrain multiple modules; scoped totals
must not be summed into a global denominator. Known counts remain useful when percentages are withheld.

## Extraction strategy and limitations

Collectors read an explicit committed Artemis tree through `git archive` and `git show` in temporary
directories. They do not switch, reset or clean the source checkout; dirty files cannot affect inputs.
The implementation reuses CodeStats's JavaParser/Gson libraries, TypeScript compiler, YAML parser,
Zod schemas, router and shared UI components.

- **Server inventory:** a separate JavaParser pass finds potential Spring mappings independently of
  springdoc. It supports class/method composition, path arrays, explicit methods and resolvable string
  constants. JavaParser 3.28.2 supports Artemis's unnamed variables, lambda/catch parameters and
  record patterns. Profiles, conditional controllers and mapping restrictions remain evidence. Parse failures,
  dynamic/constrained paths, custom or inherited mappings and programmatic registration produce
  limitations. Implicit HEAD/OPTIONS and framework/third-party routes are outside this static inventory.
- **Specification:** YAML/JSON parsing checks relevant references and joins method/path identities to
  the independent inventory. Invalid, ambiguous, unavailable or revision-mismatched inputs cannot
  establish absence. Unsupported server URL prefixes or variables require explicit reconciliation.
  This is not a complete OpenAPI semantic validator.
- **Generated transport:** TypeScript analysis indexes actual HTTP implementations and resource
  helpers. Dynamic methods, URLs, mutable bindings and unsupported delegation retain diagnostics.
  Missing output is unknown; metadata-only output does not establish transport availability.
- **Production callers:** syntax/symbol analysis covers import aliases, Angular injection, ordinary URL
  expressions, inherited helpers, stable receiver aliases and supported adapter/wrapper chains.
  Computed dispatch, recursion, multiple terminal branches, mutation and unsupported expressions remain
  unresolved. Complete static assessment requires matching inputs, a complete inventory/transport scan
  and no applicable unresolved calls or parse diagnostics. Bound limitations affect their candidate
  server operations; unbound limitations constrain every REST scope. Complete manual/mixed usage
  remains migration work, rather than an analysis gap. `generated-only` and `no-calls` describe the
  committed source scope, never runtime behavior. Matching relevance metadata is applied before
  calculating adoption denominators.

Source inventory describes potential routes, not a proven deployment route set. Profile/package
selection can limit the emitted specification. Runtime activation, wire compatibility and user flows
need separate evidence. Limitations retain source anchors, affected scope and concrete next steps.

## Evidence and readiness

Snapshots record the Artemis commit, schema/analyzer/mapping versions, input SHA-256 hashes,
assumptions and generation/pruning provenance. Storage at one commit does not prove that generated
output came from matching inputs. A declared generator version remains a declaration; recorded
provenance needs a matching generation run and artifact digest. Pruning is observed only with complete
raw and derived specifications from the same evidenced run; otherwise it is unknown.

[Assessment evidence](../report/openapi/evidence.json), selected with `--evidence`, contains optional
exceptions, verification, enforcement and web-relevance metadata. Records require source evidence,
affected scope and an exact Artemis revision/input-hash binding. The collector recomputes applicability;
stale, mismatched or insufficient records cannot establish current success. Evidence documents are
hashed but excluded from their own binding to avoid self-reference.

Exceptions require stable IDs, reasons and **review/removal conditions**. They remain visible and do
not erase manual calls. Verification records identify the check kind and result. Enforcement records
identify the rule, enablement, covered checks, scope, exclusions and exception references.

A migration **candidate** requires complete matching inventory, contracts, transport and exclusive
adoption evidence, resolved web relevance and exception reviews. **Verified** migration additionally
requires current passed wire-compatibility and runtime-flow evidence covering the claimed scope.
**Protected** additionally requires enabled, complete specification/manual-transport enforcement,
including cross-area callers; exclusions and active exceptions prevent that claim. Missing evidence
stays unknown, with explicit prerequisites in Next steps.

Independent [baseline expectations](../report/openapi/fixtures/baseline.json) are pinned to Artemis
`890f92bd9e1d9dd17b254a2fd4759c95d8629c83`. They record exact paths, symbols, source lines, hashes and
uncertainties for calendar use, cross-module search, shared tutorial-registration callers, missing
course specification coverage, missing quiz generated transport and inherited handwritten helpers.
These are source expectations, not fabricated collected results or assumptions about newer revisions.
Consult the [manifest](../public/openapi/index.json) for retained snapshots and their input identity.

The pinned [acceptance expectations](../report/openapi/fixtures/acceptance.json) independently cover eight
source examples and all 39 discovered areas at Artemis `1e68e12f48e2992df7ba2fdc3046a025381e5e0b`.
At that revision, the updated parser removes all 25 previous Java parse failures. Six module
inventories still have constrained/dynamic route limitations; 608 unresolved production call sites
and unassessed web relevance keep global adoption incomplete. Generation provenance, pruning,
runtime migration and enforcement remain unverified. These are evidence limitations, not dashboard
completion claims.

The baseline and acceptance fixtures intentionally remain tied to those revisions. Their counts
describe those snapshots, not the latest dashboard data. The manifest identifies the latest retained
snapshot; report verification checks the newest retained OpenAPI snapshot. The UI archive has its own fixed revision.

## Collection and reproduction

Use **Node 24, npm and a JDK 17+**. Required JavaParser/Gson JARs are tracked in `report/server/lib/`.
The collector accepts `--repo`, `--ref` and `--output`. Refresh against the committed submodule pin:

```sh
git submodule update --init artemis
artemis_revision=$(git rev-parse HEAD:artemis)
npm run report:openapi -- --ref "$artemis_revision"
npm run report:openapi:verify
```

Pass the Artemis revision explicitly. The OpenAPI collector discovers the committed specification and uses
tracked mapping/evidence defaults. `--spec`, `--spec-ref`, `--raw-spec`, `--raw-spec-ref`,
`--generation-evidence`, `--mapping` and `--evidence` support alternate inputs; use a separate output
directory for experiments. `--raw-spec-ref` requires `--raw-spec`.

OpenAPI fingerprints bind analyzer/schema sources and versions, parser JARs, lockfile, mapping,
evidence, input bytes and revisions. Changes invalidate cache reuse; `--rebuild` forces extraction.
Validated snapshots and manifest entries bind digests and identity. Logical `analyzedAt` uses the
latest input commit time, not the wall-clock collection time, making unchanged rebuilds byte-identical.

Collection adds/replaces the requested revision and preserves earlier entries/files. Recollecting a
revision with different configuration replaces that entry. Historical snapshots retain their original
analyzer evidence; isolated reproduction checks the pinned snapshot against the current collector.

`report:openapi:verify` defaults to the newest retained OpenAPI revision, repository `artemis` and
output `public/openapi`. It validates every retained artifact, rejects missing or unlisted files,
then rebuilds the newest snapshot in isolation and compares decoded bytes and identity. It never
repairs data. `--ui-manifest` enables an optional strict cross-dashboard revision check.

New artifacts use `<commit>.json.gz`. The manifest SHA-256 covers the decoded canonical JSON,
not the compression bytes. Node and browsers decode gzip before the same schema, identity and
integrity checks. Plain `.json` history is also supported. Lossless compression reduces the current
multi-megabyte reports to about 1 MB each; no caller or diagnostic evidence is removed.

To reproduce from a sibling checkout without changing public artifacts:

```sh
artemis_revision=$(git rev-parse HEAD:artemis)
source_repo=/path/to/Artemis
npm run report:openapi:verify -- --repo "$source_repo" --ref "$artemis_revision"
```

For experimental OpenAPI inputs, run the collector with a temporary `--output`; a fresh manifest
contains only that revision, so compare its snapshot rather than the whole historical index.

## CI and verification

The [collection workflow](../.github/workflows/daily-report.yml) checks `origin/develop`
hourly and on dispatch. It collects OpenAPI at that SHA in a temporary directory,
validates every retained snapshot and independently reproduces the latest. Only verified
output replaces the public directory. Failures and timeouts preserve the previous files
and submodule pin. The status file records the attempted commit, run link, published
OpenAPI commit and frozen UI revision. Older UI failures are ignored. Repeated identical
results produce no heartbeat commit.

The main-only deploy key publishes the validated evidence. The reusable Pages workflow
builds the exact commit and verifies both the active report and the archive against their
respective manifests. The result job reports collection failure after deployment, allowing
the banner to link to the failed run. The independent health check cancels stalled runs,
compares deployed OpenAPI evidence with upstream, checks failure status and requests
recovery when no healthy collector is active. Problems fail the Actions run directly.
The UI archive never triggers retries for lag. See [publication rules](branch-protection.md).

Dashboard components and loaders are lazy-loaded behind separate route error boundaries. A failed
report or route chunk does not remove shared navigation or prevent loading the other dashboard.
An unavailable optional status file does not stop either report.

[PR CI](../.github/workflows/ci.yml) validates the frozen UI archive, independently reproduces the
OpenAPI report and checks source acceptance and artifact diffs.
It also runs the standard checks and full Chromium/Firefox browser suite. Local checks are:

```sh
npm ci
git submodule update --init artemis
npm run lint
npm run format:check
npm run typecheck:report
OPENAPI_AUDIT_REPO=artemis npm test
npm run build
npm run report:openapi:verify
npx playwright install chromium firefox
npm run test:e2e -- --workers=1
```

`OPENAPI_AUDIT_REPO` enables the committed-source acceptance audit, which is skipped without it.
Use another read-only Artemis Git repository path if the submodule is unavailable. The browser
example uses one worker locally; CI uses two workers with retries.

Tests cover schemas, extraction fixtures, pinned source expectations, exclusions, wrappers, scope,
evidence bindings, cache invalidation, history/integrity, isolated reproduction and dashboard behavior.
Passing these checks establishes report correctness within documented limits, not runtime migration
or successful hosted publication.

# Caldova — Commercial Operations

A Fabric-embedded [Rayfin 2.0](https://rayfin.ai/docs/reference/changelog#upgrade-to-20)
data app presenting commercial performance across the Caldova product
portfolio: sales, demand plan variance, regional contribution and campaign delivery.

The dashboard is portfolio-wide by design. Every tracked product is measured
against the same baseline demand plan over the same rolling window, so a product
running away from plan is discovered by reading the data rather than by a
hardcoded filter.

## Setup

Use Node.js 24 LTS and npm. Deploy the Caldova semantic model and publish the
data agent by following the [attendee instructions](../../instructions/README.md).
You need access to a Fabric workspace that supports Rayfin Functions.

From the repository root, install the app and Functions dependencies:

```bash
cd src/caldova-insights
npm ci
npm --prefix rayfin/functions ci
npx rayfin --version
```

The CLI, SDK and Functions worker are pinned to `2.0.0`. Configure
[`fabric.yaml`](#fabric-connection-profiles) for the semantic model before building.

## Panels

| Panel | Source |
| --- | --- |
| Headline metrics | `sales_order_lines` measures plus baseline plan variance |
| Revenue by category | Daily revenue across the whole catalogue |
| Performance against plan | `ForecastActualDaily` vs baseline forecast version |
| Regional variance | `ForecastActualDaily` by region |
| Campaign delivery | `CampaignSignals` telemetry |
| Analyst assistant | `CaldovaAnalyst` data agent via a Rayfin function |

### Two data caveats worth knowing

- **Plan comparisons use the *baseline* forecast version.** Later forecast
  versions have already absorbed observed uplift, so comparing against them
  understates variance against the original commitment.
- **Campaign performance is delivery to date, not the whole season.** Telemetry
  covers the launch plan's observed days only — the plan runs to 2026-11-26 but
  the dataset stops at the as-of boundary — so spend is a partial-season figure.
  It is not comparable to a full-campaign projection.

## Analyst assistant

The chat calls a Rayfin user data function that queries the published data agent
over MCP. The previous sample used a delegated Fabric token. Rayfin 2.0
requires application authentication for external connections: the data agent
sees the Fabric app item owner's permissions, not the caller's. Application
authentication is an explicit opt-in for a test deployment.

The agent endpoint is per-workspace, so it is supplied as configuration rather
than hardcoded. The function reads `DATA_AGENT_MCP_URL` via `ctx.getSecret` and
fails with an actionable error when it is unset — no default is committed,
because a wrong inherited URL surfaces as an opaque `404` far from its cause.

Read the value for a workspace with:

```bash
fabio data-agent mcp-url --workspace <workspace-id> --id <agent-id>
```

After deploying, confirm `npx rayfin up status` shows the intended item, then
set the secret through the masked prompt:

```bash
npx rayfin secret set DATA_AGENT_MCP_URL
npx rayfin --json secret list
```

For local function debugging, add `DATA_AGENT_MCP_URL` to
`rayfin/functions/local.settings.json` under `Values`; `ctx.getSecret` falls
back to `process.env`. That file is gitignored.

## Fabric connection profiles

`fabric.yaml` carries one profile per target workspace. It is **not tracked in
git**, because it holds workspace-specific coordinates. Seed it from the
committed template on first checkout:

```bash
cp fabric.example.yaml fabric.yaml   # then fill in your workspace/item ids
```

Without it the build stops at its first step with
`Config file 'fabric.yaml' not found`, because `npm run build` runs
`fabric-app-data generate` and `src/lib/fabric-client.ts` imports the result.

The template ships a single `default` profile. Add one profile per target
workspace if you deploy to more than one, and switch between them with:

```bash
node node_modules/@microsoft/fabric-app-data-cli/dist/index.js use <profile> -o src/fabric.generated.ts
```

Two traps in that command, both learned the hard way:

- **Do not invoke this CLI through `npx` or `node_modules/.bin`.**
  `fabric-app-data-cli@2.0.0` guards its entrypoint with
  `resolve(process.argv[1]) === fileURLToPath(import.meta.url)`. Run through the
  `.bin` symlink those two paths differ, so the CLI **exits 0 and does nothing** —
  no output, no file, no error. The `build` scripts call the real `dist/index.js`
  path for the same reason.
- **Pass `-o` explicitly.** Without it the CLI writes `fabric.generated.ts` to
  the project root instead of `src/`.

### Two switches, and they must agree

Targeting a different workspace means changing **two independent things**:

| Command | Controls |
| --- | --- |
| `fabric-app-data use <profile>` | the semantic model workspace/item ids baked into the bundle |
| `npx rayfin up switch <workspace>` | the recorded Rayfin backend URL, publishable key and item id |

They are not linked. Changing one without the other produces an app served from
one workspace while querying another — which fails at query time, not at build
time, because `build:fabric` happily bakes whichever profile is active into
`fabric.generated.ts` and `src/lib/fabric-client.ts` reads it verbatim.

So switch the profile **before** deploying, and confirm the ids afterwards:

```bash
node node_modules/@microsoft/fabric-app-data-cli/dist/index.js use <profile> -o src/fabric.generated.ts
grep workspaceId src/fabric.generated.ts
```

The `DATA_AGENT_MCP_URL` secret is also **per deployed item**, so it does not
travel with a profile switch. Each workspace needs its own — see the Analyst
assistant section above.

## Local checks

```bash
npm run build:fabric  # generates src/fabric.generated.ts from fabric.yaml
npm run lint
npm test
npx tsc --noEmit
npm --prefix rayfin/functions run build
```

### Working on the layout

The app expects the Fabric portal embed for authentication, so it cannot be
opened directly on localhost. To iterate on the UI, a preview harness renders the
real dashboard against fixtures that mirror the live query shapes:

```bash
npm run preview:layout
```

### Debugging Functions in the Fabric portal

After the first deployment, use Azure Functions Core Tools to run the worker
locally. On a fresh checkout, copy `rayfin/functions/host.example.json` to
`rayfin/functions/host.json`. For an existing local `host.json`, update the
Preview extension bundle version to `[4.49.0, 5.0.0)` without replacing other
local settings.

Run `npx rayfin dev functions apply` to start the worker. In separate terminals,
run `npm run dev` and then `npm run test:fabric` to open the embedded app
(requires `playwright-cli`). Without a local Functions host, the app continues
to call the deployed worker.

### Deploying

> [!WARNING]
> Deploy only to an isolated workspace with synthetic data. Restrict access to
> the demo participants and use an app item owner with access only to the demo
> resources. Fabric portal sign-in does not make the assistant caller-scoped.

For that workspace, confirm the target profile in `fabric.yaml` and add the
following to the existing `services.functions` block in your local
`rayfin/rayfin.yml`. The CLI rejects an enabled Functions service without this
setting. Keep this opt-in out of source control.

```yaml
services:
  functions:
    auth:
      type: application
```

Sign in, then preview and deploy to the same workspace:

```bash
npx rayfin login
npx rayfin up --dry-run --workspace-uri "<Fabric workspace URL>"
npx rayfin up --workspace-uri "<Fabric workspace URL>"
npx rayfin up status
```

Pass `--item-name "<test item>"` to both `up` invocations to deploy an isolated
test item instead of the default.

Pass the public Fabric portal URL for the target workspace. `rayfin up` derives
the workspace ID and service endpoint from that URL:

```bash
npx rayfin up --workspace-uri "https://app.fabric.microsoft.com/groups/<workspace-id>/list"
```

`rayfin up` appends the deployment's static hosting origin to
`services.auth.allowedRedirectUris` in `rayfin.yml`. Keep workspace-specific
changes out of commits.

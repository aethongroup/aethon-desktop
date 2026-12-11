# Where each vendor's operations come from

One line per vendor that is not in the list, with what was tried and what came back. A vendor recorded here as
"no readable spec" is a fact; a vendor quietly missing is a gap nobody can see. When a source is found, the app
is added with `tools/catalogue/import.mjs` and its line here says which source it was read from.

## Read, and in the list

| vendor | source | shape |
|---|---|---|
| HubSpot | `https://api.hubapi.com/public/api/spec/v1/specs` (the endpoint that replaced `api-catalog-public/v1/apis` in 2024) | REST, 20 group specs |
| Shopify | introspection at `https://shopify.dev/admin-graphql-direct-proxy/2026-10` | **GraphQL**, one endpoint per shop: `https://{shop}.myshopify.com/admin/api/2026-10/graphql.json`. Shopify's REST Admin API is legacy since 2024-10 and new public apps must use GraphQL, so there is no REST spec to read |
| ~120 others | `https://api.apis.guru/v2/list.json` | REST, OpenAPI 2/3 |

## Not in the list, and why (measured 2026-12-11)

| vendor | what was tried | what came back |
|---|---|---|
| Zendesk | `https://developer.zendesk.com/zendesk/oas.yaml` | **YAML**, http 200. The importer reads JSON only, so this needs a YAML reader before it can be read |
| Mailchimp | `https://api.mailchimp.com/schema/3.0/Swagger.json` | http 200, **187 paths and not one HTTP method on them** - the operations are not where a Swagger 2.0 spec puts them. Its `host` is also the placeholder `server.api.mailchimp.com`; real calls go to a per-account `usN.api.mailchimp.com`, so this is not one app with one base URL even if the paths were readable |
| Intercom | `https://api.intercom.io/openapi.json` | **http 406** |
| WordPress | `https://raw.githubusercontent.com/WP-API/wp-api-openapi/master/openapi.json` | http 404. No spec found yet at a documented URL |
| Salesforce | `https://raw.githubusercontent.com/forcedotcom/API-Schemas/main/openapi.json`; apis.guru `salesforce.local:einstein` | 404, and apis.guru's only Salesforce spec names a **localhost** server (`http://salesforce.local`), which cannot be called from anywhere |
| Monday | `https://api.monday.com/v2.json` | http 401. Monday is GraphQL at `https://api.monday.com/v2`, so the `--from graphql` path would read it once its introspection endpoint is reachable without a token |

## The rule this file follows

An app is added only when a document was read and an operation came out of it: a REST request with a method and
a public URL, a GraphQL operation with its endpoint, query text and variables, or a node the engine already
implements. A licence is declared only when the document declares one, and for a grouped app only when every
spec merged into it declares the same one. Everything else is `declared: false`, which reads as "nobody has read
this vendor's licence" and is a fact rather than a gap to fill in with a guess.

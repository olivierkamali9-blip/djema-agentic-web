# Djema Bunia — an open agentic marketplace (demo)

Entry in the **Open Agentic Web Challenge**. A small classified-ads marketplace for Bunia (DR Congo) with a
price-negotiation assistant that runs **in the visitor's browser**, with the visitor's own AI key. The site never
pays for model calls and never sees the key.

**All listings are invented demo data. Saving an offer contacts no real seller.**

## What the agent network does
- `djema_assistant` (front agent): reads the listings, adds to the shortlist when asked, delegates price questions.
- `price_negotiator`: checks whether an asking price is fair against comparable listings of the same category
  (quartiles of the other listings, a verdict, an opening offer, a target and a ceiling), refuses to give a verdict
  with fewer than 5 comparables, and saves an offer with a message in French, Swahili or Lingala.
- Grounded capabilities (site actions): `get_site_state`, `assess_price`, `shortlist_add`, `send_offer`.
- **Irreversible action:** `send_offer` always opens a confirmation dialog first, showing the listing, the amount
  and the message. Swahili and Lingala wording is marked "not yet checked by a speaker".

## Public files
`agent-manifest.json`, `djema_market.network.json` (built from `djema_market.hocon`), `links.json`,
`agent-mcp.json`, `.well-known/`, `bridge/`.

## Run it locally
```
node skills/agentify-website/scripts/serve_site.mjs .   # or any static server that sends CORS headers
node --test "tests/*.test.mjs"
node --test agent/negotiationCore.test.mjs
```
Built with the `agentify-website` skill and browser runtime from
https://github.com/cognizant-ai-labs/agentic-web (runtime licence in `runtime/LICENSE.txt`).
Pricing logic: `agent/negotiationCore.mjs` (no network, no dependencies, 9 tests).

Licence: MIT for this site's own code.

# VOYANTRA Phase 1 backend

Extract the ZIP at the project root so this file lands in backend/voyantra-ai. This is an add-on, not a replacement server. Use Node 22+ and an existing Express application with a mysql2 promise pool. Gemini uses native fetch, so no additional SDK is needed.

## Local check

Keep backend/.env untracked. Check that .env is ignored and has never been committed. Put GEMINI_API_KEY in the backend environment only. The optional GEMINI_MODEL override defaults to gemini-3.1-flash-lite. Do not use a VITE_ prefix. In Render, put each variable's name in Key and only its value in Value.

Run from backend.

    node --test voyantra-ai/test.cjs
    node --env-file=.env voyantra-ai/check.cjs

The second command sends one public Dubai sample to Gemini and uses quota. Success prints Gemini OK with counts. No key is printed. For missing_key check the working directory and environment. For HTTP 400 check key validity and model schema support, 403 check permissions, 404 check model access, 429 check quota. A local check does not validate Render.

## Express integration

Run schema.sql once against your chosen MySQL database, staging first. Load your environment before importing this module. Mount before the catch-all or 404 handler. Adapt the three project-specific dependencies below. For ES modules use a default import of index.cjs.

    const ai = require('./voyantra-ai/index.cjs')
    ai.mount(app, {
      pool: promisePool,
      guard: packageAiRateLimiter,
      lookup: async id => {
        const p = await findPublishedPackageById(id)
        if (!p) return null
        return {
          id: String(p.id), name: p.name, destination: p.destination,
          days: Number(p.days), nights: Number(p.nights),
          includes: p.includes, bases: p.bases, nightSplit: p.nightSplit,
          rooms: p.publicRooms, transfers: p.publicTransfers, policies: p.publicPolicies
        }
      }
    })

For a callback-based mysql2 pool pass pool.promise(). Implement the guard using existing access controls and rate limits. Use only published, public fields. If the catalogue is frontend-only, make a server-side copy of the public inventory first. Do not take prices, prompts or catalogue data from the browser. See examples.json for sample input. Each base needs a positive number of nights. If no bases are supplied the destination is the only base. If no split is provided nights are distributed evenly with earlier bases receiving the remainder. For a 4-night, two-hotel stay supply both bases and nightSplit [2,2]. This preview supports 2–31 days with days = nights + 1. Other formats need operator review.

## Frontend contract

Call GET /api/packages/:id/ai-details from View Details using the existing API client. Map overview and highlights to Overview, itinerary to Itinerary, stays plus rooms and transfers to Stay & Transfers, policies to Policies and faq to FAQ. Render strings as plain text. Add travel dates from the selected single date on the client. Cache only generic package drafts. Customizations, party, checkout and pricing remain separate. Never use the AI response for a confirmed reservation.

The source field is generated, cache, uncached or fallback. On fallback retain existing package details and show that the day plan is unavailable. For 422 show duration review required. For 503 keep the existing UI. Validate the first request returns generated and a repeat returns cache. Check each destination independently. The database cache key changes with package content, model and prompt revision. Bump v1 in index.cjs when changing prompts. In-flight coalescing and the failure cooldown are per Node process. Multiple instances can issue simultaneous requests. Set provider spending controls and review generated facts before publication.

## Prompt for your local coding agent

Inspect this repository and integrate backend/voyantra-ai/index.cjs into the actual Express entry point using the existing MySQL promise pool, published package lookup and request limits. Do not log or commit secrets. Add schema.sql through the existing migration convention. Wire all five package tabs to the documented endpoint while preserving search, pricing, room upgrades, transfers, booking rules, desktop and mobile layout. Keep AI suggestions labelled as drafts. Preserve existing content on errors. Test Dubai, Thailand and Doha, repeated requests, invalid durations and provider failures. Report modified files and any manual migration steps. Do not deploy.

# Avelia Bloom — Repository Guidelines

## Project boundary

- This repository is the standalone Avelia Bloom website.
- Never implement Avelia features in `rahul-dev-web/local-business-demo-studio`.
- Do not add runtime dependencies on Local Business Demo Studio routes, schemas, components, or environment variables.
- Use the Avelia project plan in Notion as the project record.

## Scope discipline

- Work in numbered micro-batches that fit within 20 minutes, including a clear verification and Notion update.
- Stop and split work when a batch exceeds that limit.
- Avoid unrelated refactors and avoid pulling later-phase features into an earlier phase.
- Record implementation status accurately; distinguish code committed from code locally built, deployed, or production-tested.

## Ecommerce data integrity

- Do not invent product prices, stock, product reviews, ratings, shipping promotions, delivery promises, or policies.
- Keep product, shipping, tax, and policy values configurable until approved.
- Never trust client-submitted prices or order totals.
- Keep private credentials server-side. Never prefix a secret with `NEXT_PUBLIC_`.

## Engineering checks

- Keep TypeScript strict.
- Use semantic, accessible HTML and responsive layouts.
- Respect reduced-motion preferences.
- Before completing a batch, run `npm run lint`, `npm run typecheck`, and `npm run build` when an execution environment is available.
- If checks were not run, state that clearly in the batch report.

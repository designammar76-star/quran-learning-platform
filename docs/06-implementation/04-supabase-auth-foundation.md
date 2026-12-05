# Supabase Auth foundation — implementation record

## Objective

Introduce a fail-closed API authentication boundary without coupling application roles to Supabase JWT claims or adding unverified client-side authorization.

## Scope in this change set

- Add explicit public-route metadata.
- Add a global NestJS guard that validates bearer access tokens with the configured Supabase Auth user endpoint.
- Attach only the verified Supabase subject to request context.
- Keep application roles, account status, teacher verification, guardian consent, and classroom relationships outside the Auth provider.
- Document required environment variables and remote-verification latency.

## Acceptance criteria

- Missing or malformed bearer token is rejected with HTTP 401.
- Supabase Auth response 401/403 is rejected with HTTP 401.
- Provider timeout, network failure, missing configuration, or unexpected provider response fails closed with HTTP 503.
- Only explicitly decorated public routes bypass the guard.
- The guard never accepts a role supplied by the client.
- No service-role key or signing secret is required by the API guard.

## Verification status

Implementation is not considered verified until typecheck, API build, guard tests, and HTTP integration checks have actually run.

## Known limitations

- Remote token validation adds an Auth network request to every protected API request.
- The request subject is not yet mapped to an internal platform user because PostgreSQL connection/repository integration is not implemented.
- Registration, login UI, session persistence, role authorization, and child-consent flows are not included in this foundation slice.
- No Supabase project credentials have been configured or tested.

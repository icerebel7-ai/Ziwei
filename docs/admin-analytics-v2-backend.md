# Admin Analytics V2 Backend

## Scope and contract

V2 adds first-party anonymous and authenticated traffic measurement while keeping checkout and payment stages tied to server-side payment facts.

`record_analytics_event(p_event_id, p_visitor_id, p_session_id, p_event_type, p_path)` accepts only:

- `page_view` on a fixed list of canonical public application routes.
- `recharge_view` on `/recharge`.

The RPC returns `true` for a newly stored event and `false` for an idempotent replay of `p_event_id`. All three identifiers must be random UUIDv4 values. The database supplies event time and the `Asia/Shanghai` activity date; the caller cannot backdate events.

`get_admin_analytics` now returns `definitionVersion: "2"` with:

- `summary`: today's `uv`, `pv`, and visitor-to-paid conversion.
- `daily`: continuous 7, 30, or 90 day `uv` and `pv` rows.
- `funnel`: distinct visitors, recharge visitors, checkout users, paying users, and guarded conversion rates.
- `trackingStartedDate`: the earliest collected event date. UV and PV are `null` before this date so absence of historical collection is not reported as zero traffic.

Checkout users come from live-mode `payment_logs` rows whose provider checkout session was successfully created. The immutable `checkout_started_at` timestamp is set only after Dodo returns a valid session and URL; existing qualifying rows are backfilled from `created_at`. Paying users come from live-mode, completed, fulfilled, credited positive-value orders. Neither stage accepts browser analytics claims.

## Identity and privacy

The browser creates an installation-scoped visitor UUID and a tab/session-scoped session UUID. The database immediately hashes each value with SHA-256 and separate `visitor:v2:` and `session:v2:` domains. Only 32-byte hashes are persisted. UUIDv4 provides 122 bits of random entropy, so stored hashes cannot feasibly be reversed by enumerating their source space. Domain separation prevents visitor and session hashes from being correlated by equality.

The event table does not store source identifiers, IP addresses, User-Agent strings, referrers, URL query strings, fragments, emails, or page content. Authenticated requests may be associated with `auth.uid()`; the RPC has no user-ID parameter and verifies that a corresponding profile exists before retaining the association.

The allowed route list prevents accidental capture of dynamic IDs or user content. Adding a route requires an explicit migration and a privacy review.
Dynamic knowledge routes are normalized by the client to `/knowledge`. Recharge success and other recharge subroutes are normalized to `/recharge`; the database never stores either dynamic suffix.

## Security and abuse boundaries

`analytics_events` has RLS enabled and no policies. `anon` and `authenticated` have no direct table privileges; only `service_role` can access raw rows. The narrowly scoped `SECURITY DEFINER` recorder is the sole browser write path, has no dynamic SQL, derives time and auth identity inside Postgres, and grants execution only to `anon` and `authenticated`.

Event IDs make retries idempotent. Public analytics can still receive fabricated traffic from clients that continuously create new UUIDs. This data is an operational signal rather than a billing or authorization source. A future edge/WAF rate limit may reduce deliberate pollution, but IP collection is intentionally outside V2.

## Funnel interpretation

Funnel stages are period totals, not a user-level cohort join. Anonymous visitor hashes and authenticated payment users are different identity spaces. A later stage can therefore exceed an earlier stage when tracking begins mid-period, storage is blocked, or a checkout completes in a later period. In those cases the affected rate returns `null` rather than an invalid percentage above 100.

All day boundaries use `Asia/Shanghai`; timestamps remain UTC `timestamptz`. Queries filter timestamps with half-open UTC ranges before grouping to preserve index use.

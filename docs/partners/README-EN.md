# MERSAL Partner API — ILS

This package describes the partner integration contract for Palestinian shekel (ILS) only. Amounts are integer agorot (`amount_minor`); 100 means ₪1.00.

All financial write operations remain disabled until a payment provider is formally approved and settlement, ledger, security, and compliance tests pass. The proposed endpoint is not deployed by this documentation change.

Authentication uses per-partner HMAC-SHA256 signatures, timestamps, one-time nonces, scopes, rate limits, and idempotency keys. Never expose database credentials or Supabase service-role secrets to partners.

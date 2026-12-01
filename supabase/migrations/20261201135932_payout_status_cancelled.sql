-- Money audit 2026-12-01. A scheduled payout that goes out of date (a refund landed, a claim opened) is cancelled and
-- scheduled again, never edited: payout_items is append-only. Its own file, because a new enum value cannot be used
-- in the transaction that adds it.
alter type public.payout_status add value if not exists 'cancelled';

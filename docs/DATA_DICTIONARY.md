# Data and calculation reference

## Versioned input

Each dataset version has a workspace, ID, creation time, end date, digest and source counts. Imports create a new version carrying forward the other input tables from the selected upload. Selecting the demo starts a separate upload group. Parsed rows are authoritative. Raw uploaded binaries are not retained.

Use samples for the exact headers. Times are ISO 8601, interpreted in Asia/Kolkata when no offset is supplied. Offset-aware imports are converted to local time. Analytical timestamps are normalized IST text. Operational event times are Unix seconds. Use fictional IDs only.

| Source | Required values |
| --- | --- |
| bookings | booking_id, campaign_id, brand_id, channel_id, creative_id, scheduled_start, duration_seconds |
| playouts | spot_id, campaign_id, brand_id, channel_id, creative_id, actual_start, duration_seconds, source_id. booking_id is optional |
| telemetry | bucket_start at a minute boundary, market_id, event_count. Optional duplicate_count and batch_id |
| devices | device_id, last_seen, expected_interval in seconds, duplicate_count and event_count |

One data row per unique ID, or market and minute. CSV is UTF-8. Excel uses the active worksheet. Only CSV and XLSX are accepted. Invalid rows block publication. Check the first five records and correct errors before confirming.

## Measurement

- The demo ends on 7 Dec 2026 at midnight going into 8 Dec IST. The seven inclusive dates compare with 24–30 Nov. Prime time is 19:00 inclusive through 23:00 exclusive. Playout volumes count logged spots, regardless of whether the booking sample contains a reference. Daily exports use the selected filters.
- Booking IDs are normalized and direct links take precedence. Without a link the engine considers unreferenced candidates within an hour, matching campaign where present. Rank by differing fields and then absolute timing. Multiple direct links, equal rankings and competing claims are ambiguous. Missing log, duplicate, brand, campaign, channel, creative, duration and timing are ordered primary reasons. Secondary reasons stay attached. Rate is matched divided by eligible bookings, rounded to one decimal place. The tolerance boundary is inclusive.
- SignalGuard uses 28 preceding comparable days, at least seven observations per minute of day, median and max(1, MAD). The default band spans four MAD either way, floored at zero. Gaps, duplicate batches and out-of-band counts create alerts. A missing bucket is distinct from zero. Blank history does not produce an expected value. The device snapshot flags delay greater than twice the expected interval, any duplicates, or rates over 500. Delay above five intervals is high priority.
- Isolation Forest uses 64 trees and seed 42 on historical signed deviations divided by MAD. The current day and evaluation labels stay out of training. The secondary rank is negative score_samples. The evaluation uses a 0.5 cutoff. The confusion matrix is ordered TN, FP then FN, TP. Three injected labels on one day are insufficient to generalize. Device traffic is not reach or fraud evidence.
- Reviews update queue status separately from booking results. Cases have a unique source reference within a dataset, a timeline, severity and evidence. Reports retain input and rule versions plus branch outputs and evidence. Incomplete and blocked results cannot be approved.

## Persistence map

The initial Alembic revision creates datasets, users, sessions, imports, bookings, playouts, telemetry, devices, evaluation, reviews, investigations, simulations, settings, messages, schedules, runs, events, tasks, reports, audit, service, provider_calls and validated_cache. Dimensions are stored on rows. Memberships, conversation answers, timelines and result snapshots use JSON. This is a compact demo schema. It does not implement a fully normalized enterprise warehouse.

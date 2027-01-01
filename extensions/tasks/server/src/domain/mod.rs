//! Pure, zero-I/O domain logic for `opensecond-plugin-tasks`.
//!
//! Every submodule here depends only on `opensecond_core`, `opensecond_api`,
//! `opensecond_plugin_sdk`, `jiff`, `regex`, `serde`, and `serde_json` — never on database or
//! server internals — so all ranking, filtering, parsing, staleness, reporting, and work-item
//! state machine rules are deterministic and unit-testable in isolation.

pub mod compass;
pub mod filter;
pub mod needs;
pub mod parse;
pub mod report;
pub mod stale;
pub mod work_items;
pub mod working;

use jiff::Timestamp;
use jiff::civil::Date;
use opensecond_api::needs_you::UrgencyTier as ApiUrgencyTier;
use opensecond_api::time::{Day as ApiDay, Timestamp as ApiTimestamp};
use opensecond_core::needs_you::UrgencyTier as CoreUrgencyTier;

/// Formats a [`Timestamp`] in the server's canonical UTC millisecond RFC 3339 representation
/// (`2026-11-24T21:57:53.410Z`).
#[must_use]
pub fn timestamp_to_api(instant: Timestamp) -> ApiTimestamp {
    ApiTimestamp::new(instant.strftime("%Y-%m-%dT%H:%M:%S%.3fZ").to_string())
}

/// Formats a calendar [`Date`] in the server's wire `YYYY-MM-DD` representation.
#[must_use]
pub fn day_to_api(date: Date) -> ApiDay {
    ApiDay::new(date.to_string())
}

/// Converts a core [`CoreUrgencyTier`] into its API wire [`ApiUrgencyTier`].
#[must_use]
pub fn urgency_to_api(tier: CoreUrgencyTier) -> ApiUrgencyTier {
    ApiUrgencyTier::from(tier.as_str())
}

/// Parses an API wire [`ApiTimestamp`] into a [`Timestamp`].
#[must_use]
pub fn parse_api_timestamp(ts: &ApiTimestamp) -> Option<Timestamp> {
    ts.as_str().parse().ok()
}

/// Parses an API wire [`ApiDay`] (or ISO timestamp prefix) into a [`Date`].
#[must_use]
pub fn parse_api_day(day: &ApiDay) -> Option<Date> {
    day.as_str().get(..10)?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_timestamps_days_and_urgency() {
        let ts: Timestamp = "2026-11-24T21:57:53.410Z".parse().unwrap();
        let api_ts = timestamp_to_api(ts);
        assert_eq!(api_ts.as_str(), "2026-11-24T21:57:53.410Z");
        assert_eq!(parse_api_timestamp(&api_ts), Some(ts));

        let day: Date = "2026-11-24".parse().unwrap();
        let api_day = day_to_api(day);
        assert_eq!(api_day.as_str(), "2026-11-24");
        assert_eq!(parse_api_day(&api_day), Some(day));

        assert_eq!(urgency_to_api(CoreUrgencyTier::Now), ApiUrgencyTier::Now);
        assert_eq!(urgency_to_api(CoreUrgencyTier::Soon), ApiUrgencyTier::Soon);
        assert_eq!(
            urgency_to_api(CoreUrgencyTier::Quiet),
            ApiUrgencyTier::Quiet
        );
    }
}

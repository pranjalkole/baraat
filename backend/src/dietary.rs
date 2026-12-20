use std::collections::HashSet;

use crate::{error::ApiError, models::DietaryCounts};

pub const DIETARY_PREFS: &[&str] = &[
    "unspecified",
    "vegetarian",
    "jain",
    "vegan",
    "eggetarian",
    "non_veg",
    "other",
];

fn map_alias(v: &str) -> Option<&'static str> {
    match v {
        "" | "unspecified" | "none" | "unknown" | "-" | "—" => Some("unspecified"),
        "vegetarian" | "veg" | "veggie" | "pure veg" | "pure-veg" => Some("vegetarian"),
        "jain" | "jain veg" | "jain vegetarian" => Some("jain"),
        "vegan" | "plant based" | "plant-based" => Some("vegan"),
        "eggetarian" | "egg" | "eggs" | "eggiterian" => Some("eggetarian"),
        "non_veg" | "non-veg" | "non veg" | "nonveg" | "non vegetarian" | "non-vegetarian"
        | "meat" => Some("non_veg"),
        "other" => Some("other"),
        _ => None,
    }
}

/// Strict normalization for API writes (create household, edit dietary, public RSVP).
pub fn normalize_dietary_pref(raw: Option<&str>) -> Result<String, ApiError> {
    let Some(s) = raw else {
        return Ok("unspecified".to_string());
    };
    let normalized = s.trim().to_lowercase();
    map_alias(&normalized)
        .map(str::to_string)
        .ok_or_else(|| {
            ApiError::BadRequest(format!(
                "Invalid dietary preference '{s}'. Allowed values: {}",
                DIETARY_PREFS.join(", ")
            ))
        })
}

/// Lenient normalization for spreadsheet import.
/// Unrecognized non-empty values map to `"other"` so the batch import succeeds
/// and returns the raw label so it can be preserved in `dietary_notes`.
pub fn normalize_dietary_pref_lenient(raw: Option<&str>) -> (String, Option<String>) {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return ("unspecified".to_string(), None);
    };
    let lower = s.to_lowercase();
    if let Some(pref) = map_alias(&lower) {
        (pref.to_string(), None)
    } else {
        ("other".to_string(), Some(s.to_string()))
    }
}

/// Trims, splits on comma/semicolon, deduplicates case-insensitively, and joins with `", "`.
pub fn normalize_allergies(raw: Option<&str>) -> Option<String> {
    let items = parse_allergy_list(raw);
    if items.is_empty() {
        None
    } else {
        Some(items.join(", "))
    }
}

pub fn parse_allergy_list(raw: Option<&str>) -> Vec<String> {
    let Some(s) = raw else {
        return Vec::new();
    };
    let mut seen: HashSet<String> = HashSet::new();
    let mut out = Vec::new();
    for part in s.split(|c| c == ',' || c == ';') {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        let key = trimmed.to_lowercase();
        if key == "none" || key == "nil" || key == "n/a" || key == "na" || key == "-" {
            continue;
        }
        if seen.insert(key) {
            out.push(trimmed.to_string());
        }
    }
    out
}

pub fn clean_optional_text(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

pub fn increment_dietary_count(counts: &mut DietaryCounts, pref: &str) {
    match pref {
        "vegetarian" => counts.vegetarian += 1,
        "jain" => counts.jain += 1,
        "vegan" => counts.vegan += 1,
        "eggetarian" => counts.eggetarian += 1,
        "non_veg" => counts.non_veg += 1,
        "other" => counts.other += 1,
        _ => counts.unspecified += 1,
    }
}

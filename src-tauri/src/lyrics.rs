use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LyricLine {
    pub time_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackLyrics {
    pub track_key: String,
    pub synced: bool,
    pub lines: Vec<LyricLine>,
    pub plain_lyrics: Option<String>,
    pub instrumental: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsSearchCandidate {
    pub id: u64,
    pub track_name: String,
    pub artist_name: String,
    pub album_name: Option<String>,
    pub duration_sec: Option<u64>,
    pub lyrics: TrackLyrics,
}

static LYRICS_CACHE: OnceLock<Mutex<HashMap<String, Option<TrackLyrics>>>> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, Option<TrackLyrics>>> {
    LYRICS_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for byte in input.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            b' ' => out.push_str("%20"),
            b => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Strip common video/streaming noise from track titles (e.g. "(Official Video)", "[MV]")
pub fn clean_track_title(raw: &str) -> String {
    let mut s = raw.trim().to_string();

    // Remove trailing/inline bracketed tags containing noise keywords
    let noise_keywords = [
        "official",
        "music video",
        "video",
        "lyric",
        "lyrics",
        "audio",
        "visualizer",
        "mv",
        "hd",
        "4k",
        "remaster",
        "live",
    ];

    for (open, close) in [('(', ')'), ('[', ']')] {
        loop {
            let mut removed = false;
            if let Some(start) = s.find(open) {
                if let Some(rel_end) = s[start..].find(close) {
                    let end = start + rel_end;
                    let inner = s[start + 1..end].to_lowercase();
                    if noise_keywords.iter().any(|kw| inner.contains(kw)) {
                        s = format!("{}{}", s[..start].trim_end(), s[end + 1..].trim_start());
                        removed = true;
                    }
                }
            }
            if !removed {
                break;
            }
        }
    }

    // Strip " - Topic" or trailing separators
    s.trim().to_string()
}

fn clean_artist_name(raw: &str) -> String {
    let s = raw.trim();
    let stripped = s.strip_suffix(" - Topic").unwrap_or(s);
    // Use primary artist if comma-separated
    stripped.split(',').next().unwrap_or(stripped).trim().to_string()
}

/// Parse LRC timestamped string into sorted Vec<LyricLine>
pub fn parse_lrc(lrc: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();

    for raw_line in lrc.lines() {
        let mut rest = raw_line.trim();
        if rest.is_empty() {
            continue;
        }

        let mut timestamps = Vec::new();

        // Parse one or more leading [mm:ss.xx] tags
        while rest.starts_with('[') {
            if let Some(end_idx) = rest.find(']') {
                let tag = &rest[1..end_idx];
                if let Some(ms) = parse_lrc_timestamp(tag) {
                    timestamps.push(ms);
                    rest = rest[end_idx + 1..].trim_start();
                    continue;
                }
            }
            break;
        }

        if timestamps.is_empty() {
            continue;
        }

        let text = rest.trim().to_string();
        if text.is_empty() {
            continue;
        }

        for time_ms in timestamps {
            lines.push(LyricLine {
                time_ms,
                text: text.clone(),
            });
        }
    }

    lines.sort_by_key(|l| l.time_ms);
    lines
}

fn parse_lrc_timestamp(tag: &str) -> Option<u64> {
    // Supports mm:ss.xx, mm:ss.xxx, or mm:ss
    let parts: Vec<&str> = tag.split(':').collect();
    if parts.len() != 2 {
        return None;
    }

    let mins: u64 = parts[0].trim().parse().ok()?;
    let sec_part = parts[1].trim();

    let (secs, millis) = if let Some((s, frac)) = sec_part.split_once('.') {
        let s_val: u64 = s.parse().ok()?;
        let frac_trimmed = &frac[..frac.len().min(3)];
        let ms_val: u64 = match frac_trimmed.len() {
            1 => frac_trimmed.parse::<u64>().ok()? * 100,
            2 => frac_trimmed.parse::<u64>().ok()? * 10,
            3 => frac_trimmed.parse::<u64>().ok()?,
            _ => 0,
        };
        (s_val, ms_val)
    } else {
        let s_val: u64 = sec_part.parse().ok()?;
        (s_val, 0)
    };

    Some(mins * 60_000 + secs * 1000 + millis)
}

#[derive(Debug, Deserialize)]
struct LrcLibResponse {
    #[serde(default)]
    id: u64,
    #[serde(rename = "trackName", default)]
    track_name: String,
    #[serde(rename = "artistName", default)]
    artist_name: String,
    #[serde(rename = "albumName")]
    album_name: Option<String>,
    #[serde(default)]
    duration: Option<f64>,
    #[serde(rename = "syncedLyrics")]
    synced_lyrics: Option<String>,
    #[serde(rename = "plainLyrics")]
    plain_lyrics: Option<String>,
    #[serde(default)]
    instrumental: bool,
}

fn curl_get_json(url: &str) -> Result<Option<String>, String> {
    let output = Command::new("curl")
        .args([
            "-s",
            "--max-time",
            "5",
            "-H",
            "User-Agent: LinuxDynamicIsland/0.1.0 (https://github.com/baguse/dynamic-island)",
            url,
        ])
        .output()
        .map_err(|e| format!("Failed to execute curl: {e}"))?;

    if !output.status.success() {
        return Err("Lyrics HTTP request failed".to_string());
    }

    let body = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if body.is_empty() {
        return Ok(None);
    }

    Ok(Some(body))
}

fn build_track_lyrics(track_key: String, item: LrcLibResponse) -> Option<TrackLyrics> {
    if item.instrumental {
        return Some(TrackLyrics {
            track_key,
            synced: false,
            lines: Vec::new(),
            plain_lyrics: None,
            instrumental: true,
        });
    }

    if let Some(ref synced_raw) = item.synced_lyrics {
        let parsed = parse_lrc(synced_raw);
        if !parsed.is_empty() {
            return Some(TrackLyrics {
                track_key,
                synced: true,
                lines: parsed,
                plain_lyrics: item.plain_lyrics,
                instrumental: false,
            });
        }
    }

    if let Some(ref plain) = item.plain_lyrics {
        if !plain.trim().is_empty() {
            return Some(TrackLyrics {
                track_key,
                synced: false,
                lines: Vec::new(),
                plain_lyrics: Some(plain.trim().to_string()),
                instrumental: false,
            });
        }
    }

    None
}

pub fn fetch_track_lyrics(
    title: &str,
    artist: &str,
    album: Option<&str>,
    duration_ms: Option<u64>,
) -> Result<Option<TrackLyrics>, String> {
    let clean_title = clean_track_title(title);
    let clean_artist = clean_artist_name(artist);
    if clean_title.is_empty() || clean_title.eq_ignore_ascii_case("Unknown Track") {
        return Ok(None);
    }

    let track_key = format!("{}::{}", clean_artist.to_lowercase(), clean_title.to_lowercase());

    // 1. Check in-memory cache
    if let Ok(guard) = cache().lock() {
        if let Some(cached) = guard.get(&track_key) {
            return Ok(cached.clone());
        }
    }

    // 2. Try exact /api/get endpoint
    let mut url = format!(
        "https://lrclib.net/api/get?track_name={}&artist_name={}",
        url_encode(&clean_title),
        url_encode(&clean_artist)
    );
    if let Some(alb) = album {
        let trimmed_alb = alb.trim();
        if !trimmed_alb.is_empty() {
            url.push_str(&format!("&album_name={}", url_encode(trimmed_alb)));
        }
    }
    if let Some(dur) = duration_ms {
        if dur > 0 {
            url.push_str(&format!("&duration={}", dur / 1000));
        }
    }

    let mut resolved: Option<TrackLyrics> = None;

    if let Ok(Some(body)) = curl_get_json(&url) {
        if let Ok(parsed) = serde_json::from_str::<LrcLibResponse>(&body) {
            resolved = build_track_lyrics(track_key.clone(), parsed);
        }
    }

    // 3. Fallback to /api/search if exact match did not return lyrics
    if resolved.is_none() {
        let query = if clean_artist.is_empty() || clean_artist.eq_ignore_ascii_case("Unknown Artist") {
            clean_title.clone()
        } else {
            format!("{} {}", clean_artist, clean_title)
        };
        let search_url = format!("https://lrclib.net/api/search?q={}", url_encode(&query));
        if let Ok(Some(body)) = curl_get_json(&search_url) {
            if let Ok(items) = serde_json::from_str::<Vec<LrcLibResponse>>(&body) {
                let target_sec = duration_ms.filter(|&d| d > 0).map(|d| d as f64 / 1000.0);

                // Prefer synced lyrics with closest duration to the playing track
                let mut synced_items: Vec<LrcLibResponse> = items
                    .into_iter()
                    .filter(|i| i.synced_lyrics.as_ref().is_some_and(|s| !s.trim().is_empty()))
                    .collect();

                if let Some(target) = target_sec {
                    synced_items.sort_by(|a, b| {
                        let da = a.duration.map(|d| (d - target).abs()).unwrap_or(f64::MAX);
                        let db = b.duration.map(|d| (d - target).abs()).unwrap_or(f64::MAX);
                        da.partial_cmp(&db).unwrap_or(std::cmp::Ordering::Equal)
                    });
                }

                if let Some(best) = synced_items.into_iter().next() {
                    resolved = build_track_lyrics(track_key.clone(), best);
                }
            }
        }
    }

    // 4. Store in cache (cap size to 200 entries)
    if let Ok(mut guard) = cache().lock() {
        if guard.len() >= 200 {
            guard.clear();
        }
        guard.insert(track_key, resolved.clone());
    }

    Ok(resolved)
}

/// Manually search LRCLIB for candidate lyrics (synced first, up to 8 results)
pub fn search_track_lyrics(query: &str) -> Result<Vec<LyricsSearchCandidate>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let search_url = format!("https://lrclib.net/api/search?q={}", url_encode(trimmed));
    let body = match curl_get_json(&search_url)? {
        Some(b) => b,
        None => return Ok(Vec::new()),
    };

    let items: Vec<LrcLibResponse> =
        serde_json::from_str(&body).map_err(|e| format!("Failed to parse search response: {e}"))?;

    let mut candidates = Vec::new();
    for item in items {
        let id = item.id;
        let track_name = item.track_name.clone();
        let artist_name = item.artist_name.clone();
        let album_name = item.album_name.clone();
        let duration_sec = item.duration.map(|d| d.round().max(0.0) as u64);
        let key = format!("{}::{}", artist_name.to_lowercase(), track_name.to_lowercase());

        if let Some(lyrics) = build_track_lyrics(key, item) {
            candidates.push(LyricsSearchCandidate {
                id,
                track_name,
                artist_name,
                album_name,
                duration_sec,
                lyrics,
            });
        }
    }

    // Sort synced candidates before plain/instrumental
    candidates.sort_by(|a, b| b.lyrics.synced.cmp(&a.lyrics.synced));
    candidates.truncate(8);
    Ok(candidates)
}

/// Cache a user-selected manual lyric entry for the currently playing track
pub fn cache_manual_lyrics(title: &str, artist: &str, lyrics: TrackLyrics) {
    let clean_title = clean_track_title(title);
    let clean_artist = clean_artist_name(artist);
    let track_key = format!("{}::{}", clean_artist.to_lowercase(), clean_title.to_lowercase());
    if let Ok(mut guard) = cache().lock() {
        if guard.len() >= 200 {
            guard.clear();
        }
        guard.insert(track_key, Some(lyrics));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_clean_track_title() {
        assert_eq!(
            clean_track_title("Bohemian Rhapsody (Official Video)"),
            "Bohemian Rhapsody"
        );
        assert_eq!(
            clean_track_title("Nightcall [Official Music Video] [4K]"),
            "Nightcall"
        );
        assert_eq!(clean_track_title("Starboy (feat. Daft Punk)"), "Starboy (feat. Daft Punk)");
    }

    #[test]
    fn test_parse_lrc_standard_and_multi() {
        let sample = r#"
[ar:Artist]
[ti:Song]
[00:12.34] First line
[00:15.50][01:02.00] Chorus line
[00:20.123] Third line
[00:25.00]
"#;
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 4);
        assert_eq!(lines[0].time_ms, 12_340);
        assert_eq!(lines[0].text, "First line");
        assert_eq!(lines[1].time_ms, 15_500);
        assert_eq!(lines[1].text, "Chorus line");
        assert_eq!(lines[2].time_ms, 20_123);
        assert_eq!(lines[2].text, "Third line");
        assert_eq!(lines[3].time_ms, 62_000);
        assert_eq!(lines[3].text, "Chorus line");
    }

    #[test]
    fn test_url_encode() {
        assert_eq!(url_encode("Hello World & More"), "Hello%20World%20%26%20More");
    }
}

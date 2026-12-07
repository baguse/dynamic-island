use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[cfg(target_os = "linux")]
use mpris::{PlaybackStatus, PlayerFinder};

static ART_CACHE: Mutex<Option<(String, String)>> = Mutex::new(None);

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 0x3f) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 0x3f) as usize] as char } else { '=' });
    }
    out
}

fn decode_file_uri(uri: &str) -> Option<String> {
    let raw_path = uri.strip_prefix("file://")?;
    let bytes = raw_path.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                decoded.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        decoded.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(decoded).ok()
}

fn detect_image_mime(bytes: &[u8], path: &str) -> &'static str {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "image/webp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else if path.ends_with(".jpg") || path.ends_with(".jpeg") {
        "image/jpeg"
    } else if path.ends_with(".webp") {
        "image/webp"
    } else {
        "image/png"
    }
}

fn resolve_art_url(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() {
        return None;
    }
    if !trimmed.starts_with("file://") {
        return Some(trimmed.to_string());
    }
    if let Ok(cache) = ART_CACHE.lock() {
        if let Some((cached_raw, cached_data)) = cache.as_ref() {
            if cached_raw == trimmed {
                return Some(cached_data.clone());
            }
        }
    }
    let path = decode_file_uri(trimmed)?;
    let meta = std::fs::metadata(&path).ok()?;
    if meta.len() > 5 * 1024 * 1024 {
        return None;
    }
    let bytes = std::fs::read(&path).ok()?;
    let mime = detect_image_mime(&bytes, &path);
    let data_uri = format!("data:{};base64,{}", mime, encode_base64(&bytes));
    if let Ok(mut cache) = ART_CACHE.lock() {
        *cache = Some((trimmed.to_string(), data_uri.clone()));
    }
    Some(data_uri)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MediaMetadata {
    pub player_name: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub art_url: Option<String>,
    pub status: String, // "Playing", "Paused", "Stopped"
    pub position_ms: Option<u64>,
    pub length_ms: Option<u64>,
}

#[cfg(target_os = "linux")]
pub fn get_active_player_metadata() -> Option<MediaMetadata> {
    let finder = PlayerFinder::new().ok()?;

    // First try find_active, fallback to the first running player
    let player = finder
        .find_active()
        .ok()
        .or_else(|| finder.find_all().ok()?.into_iter().next())?;

    let identity = player.identity().to_string();
    let status = match player.get_playback_status().unwrap_or(PlaybackStatus::Stopped) {
        PlaybackStatus::Playing => "Playing".to_string(),
        PlaybackStatus::Paused => "Paused".to_string(),
        PlaybackStatus::Stopped => "Stopped".to_string(),
    };

    let metadata = player.get_metadata().ok();
    let title = metadata
        .as_ref()
        .and_then(|m| m.title())
        .unwrap_or("Unknown Track")
        .to_string();

    let artist = metadata
        .as_ref()
        .and_then(|m| m.artists())
        .map(|a| a.join(", "))
        .unwrap_or_else(|| "Unknown Artist".to_string());

    let album = metadata
        .as_ref()
        .and_then(|m| m.album_name())
        .unwrap_or("")
        .to_string();

    let art_url = resolve_art_url(metadata.as_ref().and_then(|m| m.art_url()));

    let length_ms = metadata
        .as_ref()
        .and_then(|m| m.length())
        .map(|d| d.as_millis() as u64);

    let position_ms = player.get_position().ok().map(|d| d.as_millis() as u64);

    Some(MediaMetadata {
        player_name: identity,
        title,
        artist,
        album,
        art_url,
        status,
        position_ms,
        length_ms,
    })
}

#[cfg(not(target_os = "linux"))]
pub fn get_active_player_metadata() -> Option<MediaMetadata> {
    None
}

#[cfg(target_os = "linux")]
pub fn play_pause() -> Result<(), String> {
    let finder = PlayerFinder::new().map_err(|e| e.to_string())?;
    let player = finder
        .find_active()
        .map_err(|e| e.to_string())
        .or_else(|_| {
            finder
                .find_all()
                .map_err(|e| e.to_string())?
                .into_iter()
                .next()
                .ok_or_else(|| "No media players found".to_string())
        })?;

    player.play_pause().map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub fn play_pause() -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn next() -> Result<(), String> {
    let finder = PlayerFinder::new().map_err(|e| e.to_string())?;
    let player = finder
        .find_active()
        .map_err(|e| e.to_string())
        .or_else(|_| {
            finder
                .find_all()
                .map_err(|e| e.to_string())?
                .into_iter()
                .next()
                .ok_or_else(|| "No media players found".to_string())
        })?;

    player.next().map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub fn next() -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn previous() -> Result<(), String> {
    let finder = PlayerFinder::new().map_err(|e| e.to_string())?;
    let player = finder
        .find_active()
        .map_err(|e| e.to_string())
        .or_else(|_| {
            finder
                .find_all()
                .map_err(|e| e.to_string())?
                .into_iter()
                .next()
                .ok_or_else(|| "No media players found".to_string())
        })?;

    player.previous().map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub fn previous() -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn seek_to(position_ms: u64) -> Result<(), String> {
    let finder = PlayerFinder::new().map_err(|e| e.to_string())?;
    let player = finder
        .find_active()
        .map_err(|e| e.to_string())
        .or_else(|_| {
            finder
                .find_all()
                .map_err(|e| e.to_string())?
                .into_iter()
                .next()
                .ok_or_else(|| "No media players found".to_string())
        })?;

    let target_dur = std::time::Duration::from_millis(position_ms);
    if let Ok(meta) = player.get_metadata() {
        if let Some(track_id) = meta.track_id() {
            if player.set_position(track_id, &target_dur).is_ok() {
                return Ok(());
            }
        }
    }

    if let Ok(curr_dur) = player.get_position() {
        let delta_us = (position_ms as i64 - curr_dur.as_millis() as i64) * 1000;
        player.seek(delta_us).map_err(|e| e.to_string())?;
        return Ok(());
    }

    Err("Player does not support seeking".to_string())
}

#[cfg(not(target_os = "linux"))]
pub fn seek_to(_position_ms: u64) -> Result<(), String> {
    Ok(())
}

use serde::{Deserialize, Serialize};
use std::process::Command;

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/baguse/dynamic-island/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub release_name: Option<String>,
    pub published_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GitHubReleaseResponse {
    tag_name: Option<String>,
    html_url: Option<String>,
    name: Option<String>,
    published_at: Option<String>,
    body: Option<String>,
    message: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct SemVer {
    major: u64,
    minor: u64,
    patch: u64,
    is_prerelease: bool,
}

fn parse_semver(raw: &str) -> Option<SemVer> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let (core, is_prerelease) = match trimmed.split_once('-') {
        Some((c, pre)) => (c, !pre.is_empty()),
        None => (trimmed, false),
    };
    let core = core.split('+').next().unwrap_or(core);
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some(SemVer {
        major,
        minor,
        patch,
        is_prerelease,
    })
}

fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => {
            if (l.major, l.minor, l.patch) != (c.major, c.minor, c.patch) {
                (l.major, l.minor, l.patch) > (c.major, c.minor, c.patch)
            } else {
                // Stable release is newer than a prerelease of the same X.Y.Z
                !l.is_prerelease && c.is_prerelease
            }
        }
        _ => false,
    }
}

pub fn check_for_updates() -> Result<UpdateCheckResult, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let user_agent = format!(
        "LinuxDynamicIsland/{} (https://github.com/baguse/dynamic-island)",
        current_version
    );

    let output = Command::new("curl")
        .args([
            "-sSL",
            "--max-time",
            "8",
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            &format!("User-Agent: {}", user_agent),
            GITHUB_LATEST_RELEASE_URL,
        ])
        .output()
        .map_err(|e| format!("Failed to execute curl: {}", e))?;

    if !output.status.success() {
        return Err("Failed to reach GitHub Releases".to_string());
    }

    let body = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if body.is_empty() {
        return Err("Empty response from GitHub Releases".to_string());
    }

    let release: GitHubReleaseResponse =
        serde_json::from_str(&body).map_err(|e| format!("Invalid GitHub response: {}", e))?;

    if let Some(msg) = release.message {
        return Err(format!("GitHub API: {}", msg));
    }

    let raw_tag = release
        .tag_name
        .ok_or_else(|| "Latest release has no tag_name".to_string())?;
    let latest_version = raw_tag.trim().trim_start_matches(['v', 'V']).to_string();
    let release_url = release
        .html_url
        .unwrap_or_else(|| "https://github.com/baguse/dynamic-island/releases".to_string());

    let has_update = is_newer_version(&latest_version, &current_version);

    Ok(UpdateCheckResult {
        current_version,
        latest_version,
        has_update,
        release_url,
        release_name: release.name,
        published_at: release.published_at,
        notes: release.body,
    })
}

#[cfg(test)]
mod tests {
    use super::is_newer_version;

    #[test]
    fn compares_versions_correctly() {
        assert!(is_newer_version("0.1.7", "0.1.6"));
        assert!(is_newer_version("v0.2.0", "0.1.9"));
        assert!(is_newer_version("1.0.0", "1.0.0-rc.1"));
        assert!(!is_newer_version("0.1.6", "0.1.6"));
        assert!(!is_newer_version("0.1.5", "0.1.6"));
        assert!(!is_newer_version("0.1.6-beta.1", "0.1.6"));
    }
}

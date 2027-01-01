use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

fn extract_host_port(raw_url: &str) -> Result<String, String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("Server URL is empty".to_string());
    }

    let (default_port, without_scheme) = if let Some(rest) = trimmed.strip_prefix("https://") {
        (443u16, rest)
    } else if let Some(rest) = trimmed.strip_prefix("http://") {
        (80u16, rest)
    } else {
        (8080u16, trimmed)
    };

    let authority = without_scheme
        .split('/')
        .next()
        .unwrap_or("")
        .split('?')
        .next()
        .unwrap_or("")
        .split('#')
        .next()
        .unwrap_or("")
        .trim();

    if authority.is_empty() {
        return Err("Missing host in server URL".to_string());
    }

    if authority.starts_with('[') {
        // IPv6 literal, e.g. [::1]:8080 or [::1]
        if let Some(end) = authority.find(']') {
            let after = &authority[end + 1..];
            if after.is_empty() {
                return Ok(format!("{authority}:{default_port}"));
            }
            if after.starts_with(':') && after.len() > 1 {
                return Ok(authority.to_string());
            }
        }
        return Err("Invalid IPv6 host in server URL".to_string());
    }

    if authority.contains(':') {
        Ok(authority.to_string())
    } else {
        Ok(format!("{authority}:{default_port}"))
    }
}

#[tauri::command]
fn get_default_server_url() -> String {
    "https://pablo-party.nimblr.me".to_string()
}

#[tauri::command]
fn probe_server(url: String) -> Result<bool, String> {
    let addr_str = extract_host_port(&url)?;
    let addrs = addr_str
        .to_socket_addrs()
        .map_err(|e| format!("Failed to resolve {addr_str}: {e}"))?;

    let timeout = Duration::from_millis(1500);
    for addr in addrs {
        if TcpStream::connect_timeout(&addr, timeout).is_ok() {
            return Ok(true);
        }
    }
    Ok(false)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_server_url,
            probe_server
        ])
        .run(tauri::generate_context!())
        .expect("error while running Party Pack Bend Controller");
}

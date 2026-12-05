use rand::RngCore;
use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Clone, Serialize)]
pub struct BackendConnection {
    pub http_base: String,
    pub ws_base: String,
    pub token: String,
    pub port: u16,
}

pub struct SidecarManager {
    pub connection: BackendConnection,
    child: Arc<Mutex<Option<Child>>>,
}

fn find_free_port() -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to allocate ephemeral localhost port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to inspect allocated port: {e}"))?
        .port();
    drop(listener);
    Ok(port)
}

fn generate_session_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let mut out = String::with_capacity(64);
    for b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

fn resolve_backend_command() -> (String, Vec<String>, Option<PathBuf>) {
    // 1. Standalone packaged sidecar next to the PyForge desktop executable
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let sidecar_name = if cfg!(target_os = "windows") {
                "pyforge-backend.exe"
            } else {
                "pyforge-backend"
            };
            let bundled = exe_dir.join(sidecar_name);
            if bundled.exists() {
                return (bundled.to_string_lossy().into_owned(), vec![], Some(exe_dir.to_path_buf()));
            }
        }
    }

    // 2. Local monorepo development venv (when running via `tauri dev` from repo root or src-tauri/)
    if let Ok(cwd) = std::env::current_dir() {
        let candidates = [
            cwd.join("backend/.venv/bin/pyforge-backend"),
            cwd.join("../backend/.venv/bin/pyforge-backend"),
        ];
        for candidate in candidates {
            if candidate.exists() {
                let backend_dir = candidate
                    .parent()
                    .and_then(|p| p.parent())
                    .and_then(|p| p.parent())
                    .map(PathBuf::from);
                return (candidate.to_string_lossy().into_owned(), vec![], backend_dir);
            }
        }
    }

    // 3. Fallback to `uv run --directory backend pyforge-backend`
    (
        "uv".to_string(),
        vec![
            "run".to_string(),
            "--directory".to_string(),
            "backend".to_string(),
            "pyforge-backend".to_string(),
        ],
        None,
    )
}

fn wait_for_health(port: u16, timeout: Duration) -> Result<(), String> {
    let start = Instant::now();
    let addr = format!("127.0.0.1:{port}");
    while start.elapsed() < timeout {
        if let Ok(mut stream) = TcpStream::connect(&addr) {
            let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
            let req = format!(
                "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
            );
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut buf = [0u8; 256];
                if let Ok(n) = stream.read(&mut buf) {
                    let resp = String::from_utf8_lossy(&buf[..n]);
                    if resp.contains("200 OK") {
                        return Ok(());
                    }
                }
            }
        }
        std::thread::sleep(Duration::from_millis(120));
    }
    Err(format!(
        "Timed out waiting for PyForge Python Core Engine on http://127.0.0.1:{port}/api/health"
    ))
}

impl SidecarManager {
    pub fn spawn() -> Result<Self, String> {
        let port = find_free_port()?;
        let token = generate_session_token();
        let (program, args, work_dir) = resolve_backend_command();

        let mut cmd = Command::new(&program);
        cmd.args(&args)
            .env("PYFORGE_HOST", "127.0.0.1")
            .env("PYFORGE_PORT", port.to_string())
            .env("PYFORGE_TOKEN", &token)
            .env("PYFORGE_DEV_MODE", "false")
            .stdin(Stdio::null())
            .stdout(Stdio::inherit())
            .stderr(Stdio::inherit());

        if let Some(dir) = work_dir {
            cmd.current_dir(dir);
        }

        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn PyForge backend '{program}': {e}"))?;

        let manager = Self {
            connection: BackendConnection {
                http_base: format!("http://127.0.0.1:{port}"),
                ws_base: format!("ws://127.0.0.1:{port}"),
                token,
                port,
            },
            child: Arc::new(Mutex::new(Some(child))),
        };

        if let Err(err) = wait_for_health(port, Duration::from_secs(15)) {
            manager.shutdown();
            return Err(err);
        }

        Ok(manager)
    }

    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

impl Drop for SidecarManager {
    fn drop(&mut self) {
        self.shutdown();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allocates_non_zero_ephemeral_port() {
        let port = find_free_port().expect("should allocate free localhost port");
        assert!(port > 0);
    }

    #[test]
    fn generates_64_char_hex_session_token() {
        let token_a = generate_session_token();
        let token_b = generate_session_token();
        assert_eq!(token_a.len(), 64);
        assert!(token_a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(token_a, token_b);
    }
}

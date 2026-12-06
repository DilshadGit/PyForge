# Security Policy

## Supported Versions

Security updates are provided for the latest stable release (`v1.6.x`).

## Security Architecture

PyForge is designed for local-first Python development:
- The Python Core Engine binds strictly to `127.0.0.1` on an ephemeral localhost port.
- Every REST and WebSocket request requires a per-session cryptographic token generated at launch.
- File system operations enforce workspace path-traversal guards (`resolve_safe`).
- The built-in SQLite Database Viewer opens `.db` / `.sqlite3` files in read-only mode (`?mode=ro`) and permits only `SELECT`, `PRAGMA`, and `EXPLAIN` queries.
- Local crash reporting is **opt-in** and stored locally; optional AI error explanation sends context only to the endpoint/provider you explicitly configure (e.g. local Ollama or your own API key).

## Reporting a Vulnerability

If you discover a security vulnerability in PyForge, please **do not** open a public GitHub issue with exploit details. Instead, report it privately via **GitHub Security Advisories** (`Security → Advisories → Report a vulnerability` on `DilshadGit/PyForge`) or through **https://teachcloud.dev**.

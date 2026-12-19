//! Runs a bundled JavaScript file in Psychoscript and prints the value it returns.
//!
//! Usage: psychoscript-suite <bundle.js> [tail]
//! `tail` is appended to the bundle and defaults to `return await __vim.run();`, the entry of the suite bundle.
//! Exits 0 when the script finishes and 2 when Psychoscript reports an error. Whether tests passed is read
//! from the printed `pass N/M` text by scripts/run-psychoscript-suite.sh.
use psychoscript::{Limits, Runtime};
use std::process::ExitCode;
use std::time::Instant;

/// Per-slice time limit in milliseconds. Raise it with PS_SLICE_MS if a slow machine trips it.
const DEFAULT_SLICE_MS: u64 = 20_000;

fn main() -> ExitCode {
    let path = std::env::args().nth(1).expect("usage: psychoscript-suite <bundle.js> [tail]");
    let tail = std::env::args().nth(2).unwrap_or_else(|| "return await __vim.run();".into());
    let slice_ms = std::env::var("PS_SLICE_MS").ok().and_then(|v| v.parse::<u64>().ok()).unwrap_or(DEFAULT_SLICE_MS);
    let bundle = std::fs::read_to_string(&path).expect("cannot read the bundle");
    let code = format!("{bundle}\n{tail}");

    let mut limits = Limits::default();
    limits.max_source_bytes = Some(4 << 20);
    limits.slice_ms = Some(slice_ms);
    let runtime = Runtime::make().limits(limits);

    let started = Instant::now();
    let out = runtime.execute(code.as_str());
    let elapsed = started.elapsed();
    match out.result {
        Ok(value) => {
            println!("OK ({elapsed:?})\n{value}");
            ExitCode::SUCCESS
        }
        Err(diagnostic) => {
            println!("ERR ({elapsed:?}) {} {}", diagnostic.kind, diagnostic.message_lossy());
            ExitCode::from(2)
        }
    }
}

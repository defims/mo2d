// SPDX-License-Identifier: MIT OR Apache-2.0
//! Zero-dependency CLI helper reading a `.mo2d/v9.0` JSON document from stdin
//! and emitting canonical byte-deterministic JSON to stdout for cross-runtime
//! TS <-> Rust byte-parity verification (`verify/test_cross_runtime_parity.ts`).

use std::io::{self, Read, Write};

use mo2d_core::format_v9::{world_from_json_str, world_to_json_bytes};

fn main() {
    let mut input = String::new();
    if let Err(e) = io::stdin().read_to_string(&mut input) {
        eprintln!("read stdin failed: {}", e);
        std::process::exit(1);
    }
    let (world, unknown) = match world_from_json_str(&input) {
        Ok(res) => res,
        Err(e) => {
            eprintln!("world_from_json_str failed: {}", e);
            std::process::exit(2);
        }
    };
    let out = match world_to_json_bytes(&world, &unknown) {
        Ok(bytes) => bytes,
        Err(e) => {
            eprintln!("world_to_json_bytes failed: {}", e);
            std::process::exit(3);
        }
    };
    if let Err(e) = io::stdout().write_all(&out) {
        eprintln!("write stdout failed: {}", e);
        std::process::exit(4);
    }
}

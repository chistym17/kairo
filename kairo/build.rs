//! Embed `web/dist` when it exists; keep disk serving for debug builds.
//!
//! The generated module exposes `embedded_web_dir() -> Option<Dir<'static>>`.
//! A missing dist is not an error: the server then serves from disk (and shows
//! a build hint if that is missing too).

use std::path::PathBuf;

fn main() {
    println!("cargo:rerun-if-changed=web/dist");
    println!("cargo:rerun-if-changed=web/dist/index.html");
    println!("cargo:rerun-if-changed=web/dist/assets");

    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let dist = manifest.join("web").join("dist");
    let out = PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR")).join("embedded_web.rs");

    let source = if dist.join("index.html").is_file() {
        let path = dist.to_string_lossy().replace('\\', "\\\\");
        format!(
            "/// Assets embedded at build time.\n\
             pub fn embedded_web_dir() -> Option<include_dir::Dir<'static>> {{\n\
             \x20   Some(include_dir::include_dir!(\"{path}\"))\n\
             }}\n"
        )
    } else {
        "/// No dist was present at build time.\n\
         pub fn embedded_web_dir() -> Option<include_dir::Dir<'static>> {\n\
         \x20   None\n\
         }\n"
        .to_string()
    };

    std::fs::write(&out, source).expect("write embedded_web.rs");
}

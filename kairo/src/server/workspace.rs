//! Workspace path containment plus git diff/stats helpers.
//!
//! Every client-supplied path is treated as relative to the session workspace.
//! Absolute paths, `..`, and symlink escapes are rejected.

use std::path::{Component, Path, PathBuf};
use std::process::{Command, Output};

/// Resolve a client-supplied relative path inside `workspace`.
///
/// Returns `None` for absolute paths, `..` traversal, and symlinks that resolve
/// outside the workspace. The returned path is canonicalized through its
/// nearest existing ancestor, so it is safe to read even when the file is new.
pub fn resolve(workspace: &Path, raw: &str) -> Option<PathBuf> {
    let raw = raw.trim();
    if raw.is_empty() || raw.contains('\0') {
        return None;
    }

    let relative = Path::new(raw);
    if relative.is_absolute() {
        return None;
    }
    if relative
        .components()
        .any(|component| !matches!(component, Component::Normal(_) | Component::CurDir))
    {
        return None;
    }

    let candidate = workspace.join(relative);
    let mut probe = candidate.as_path();
    let mut rest: Vec<std::ffi::OsString> = Vec::new();

    loop {
        if let Ok(canonical) = probe.canonicalize() {
            let mut resolved = canonical;
            for part in rest.iter().rev() {
                resolved.push(part);
            }
            return resolved.starts_with(workspace).then_some(resolved);
        }
        let name = probe.file_name()?.to_os_string();
        rest.push(name);
        probe = probe.parent()?;
    }
}

/// Unified diff against `HEAD`, including a synthetic diff for untracked files.
pub fn diff(workspace: &Path, relative: &str) -> Option<String> {
    if let Some(output) = git(workspace, &["diff", "HEAD", "--", relative]) {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout).to_string();
            if !text.trim().is_empty() {
                return Some(text);
            }
        }
    }

    if is_untracked(workspace, relative) {
        let content = std::fs::read_to_string(workspace.join(relative)).ok()?;
        let mut out = format!("--- /dev/null\n+++ b/{relative}\n");
        for line in content.lines() {
            out.push('+');
            out.push_str(line);
            out.push('\n');
        }
        return Some(out);
    }

    Some(String::new())
}

/// `+N -M` for one path, from `git diff --numstat HEAD`.
pub fn stats(workspace: &Path, relative: &str) -> Option<String> {
    if let Some(output) = git(workspace, &["diff", "--numstat", "HEAD", "--", relative]) {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            if let Some(line) = text.lines().next() {
                let mut parts = line.split('\t');
                let added = parts.next()?;
                let deleted = parts.next()?;
                if added == "-" || deleted == "-" {
                    return Some("binary".to_string());
                }
                return Some(format!("+{added} -{deleted}"));
            }
        }
    }

    if is_untracked(workspace, relative) {
        let content = std::fs::read(workspace.join(relative)).ok()?;
        let mut lines = content.iter().filter(|byte| **byte == b'\n').count();
        if content.last().map(|byte| *byte != b'\n').unwrap_or(false) {
            lines += 1;
        }
        return Some(format!("+{lines} -0"));
    }

    None
}

fn is_untracked(workspace: &Path, relative: &str) -> bool {
    git(workspace, &["status", "--porcelain", "--", relative])
        .map(|output| String::from_utf8_lossy(&output.stdout).starts_with("??"))
        .unwrap_or(false)
}

fn git(workspace: &Path, args: &[&str]) -> Option<Output> {
    Command::new("git")
        .arg("-C")
        .arg(workspace)
        .args(args)
        .output()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn workspace() -> tempfile::TempDir {
        tempfile::tempdir().unwrap()
    }

    #[test]
    fn accepts_normal_relative_paths() {
        let dir = workspace();
        std::fs::create_dir_all(dir.path().join("src")).unwrap();
        std::fs::write(dir.path().join("src/lib.rs"), "x\n").unwrap();
        let canonical = dir.path().canonicalize().unwrap();

        assert_eq!(
            resolve(&canonical, "src/lib.rs"),
            Some(canonical.join("src/lib.rs"))
        );
        assert_eq!(
            resolve(&canonical, "./src/lib.rs"),
            Some(canonical.join("src/lib.rs"))
        );
    }

    #[test]
    fn accepts_new_files_under_the_workspace() {
        let dir = workspace();
        let canonical = dir.path().canonicalize().unwrap();
        assert_eq!(
            resolve(&canonical, "new/file.txt"),
            Some(canonical.join("new/file.txt"))
        );
    }

    #[test]
    fn rejects_escapes_and_absolute_paths() {
        let dir = workspace();
        let canonical = dir.path().canonicalize().unwrap();
        assert!(resolve(&canonical, "../etc/passwd").is_none());
        assert!(resolve(&canonical, "a/../../etc/passwd").is_none());
        assert!(resolve(&canonical, "/etc/passwd").is_none());
        assert!(resolve(&canonical, "").is_none());
    }

    #[cfg(unix)]
    #[test]
    fn rejects_symlink_escape() {
        let dir = workspace();
        let outside = tempfile::tempdir().unwrap();
        std::fs::write(outside.path().join("secret.txt"), "secret\n").unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
        let canonical = dir.path().canonicalize().unwrap();

        assert!(resolve(&canonical, "link/secret.txt").is_none());
    }

    #[test]
    fn reports_stats_and_diff_from_git() {
        let dir = workspace();
        let run = |args: &[&str]| {
            let status = Command::new("git")
                .arg("-C")
                .arg(dir.path())
                .args(args)
                .status()
                .unwrap();
            assert!(status.success(), "git {args:?} failed");
        };
        run(&["init", "-q"]);
        run(&["config", "user.email", "test@example.com"]);
        run(&["config", "user.name", "Test"]);
        std::fs::write(dir.path().join("a.txt"), "one\n").unwrap();
        run(&["add", "a.txt"]);
        run(&["commit", "-qm", "initial"]);
        std::fs::write(dir.path().join("a.txt"), "one\ntwo\n").unwrap();

        let canonical = dir.path().canonicalize().unwrap();
        assert_eq!(stats(&canonical, "a.txt").as_deref(), Some("+1 -0"));
        let diff = diff(&canonical, "a.txt").unwrap();
        assert!(diff.contains("+two"), "{diff}");
    }

    #[test]
    fn untracked_files_get_a_synthetic_diff() {
        let dir = workspace();
        let run = |args: &[&str]| {
            Command::new("git")
                .arg("-C")
                .arg(dir.path())
                .args(args)
                .status()
                .unwrap();
        };
        run(&["init", "-q"]);
        std::fs::write(dir.path().join("new.txt"), "hello\nworld\n").unwrap();

        let canonical = dir.path().canonicalize().unwrap();
        let diff = diff(&canonical, "new.txt").unwrap();
        assert!(diff.contains("--- /dev/null"));
        assert!(diff.contains("+hello"));
        assert_eq!(stats(&canonical, "new.txt").as_deref(), Some("+2 -0"));
    }
}

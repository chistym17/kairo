use std::path::PathBuf;

use crate::api::{AgentMode, EditPolicy};

use super::print_usage;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OutputFormat {
    Text,
    Jsonl,
}

impl OutputFormat {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "text" | "human" => Some(Self::Text),
            "jsonl" | "json" => Some(Self::Jsonl),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Text => "text",
            Self::Jsonl => "jsonl",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    Ask,
    Agent,
    /// Edit `~/.config/kairo/config.toml` interactively.
    Config,
    /// Check local configuration and workspace readiness.
    Health,
    /// Full-screen Ratatui shell (live agent events; `--demo` for static chrome).
    Tui,
    /// Local browser UI (`kairo serve`).
    Serve,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SessionArg {
    /// Interactive default: create and persist.
    New,
    /// One-shot default: in-memory only.
    Ephemeral,
    Resume(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CliArgs {
    pub command: Command,
    pub workspace: Option<PathBuf>,
    pub edit_policy: Option<EditPolicy>,
    pub output: OutputFormat,
    pub task: Option<String>,
    pub session: SessionArg,
    /// Show harness debug lines (`[agent]`, `[prompt]`, …).
    pub verbose: bool,
    /// `kairo tui --demo` — static layout shell without opening an agent.
    pub tui_demo: bool,
    /// `kairo serve --port` (0 = ephemeral).
    pub serve_port: u16,
    /// `kairo serve --open/--no-open` (default: open the browser).
    pub serve_open: bool,
}

/// How bare `kairo` presents itself. Explicit subcommands always win.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UiMode {
    /// Full-screen Ratatui interface.
    Tui,
    /// Classic scrolling terminal REPL.
    Terminal,
}

impl UiMode {
    /// From `KAIRO_UI`. Default: TUI.
    ///
    /// Common values (case-insensitive):
    /// - `tui` → full-screen UI
    /// - `terminal` → classic scrolling CLI
    ///
    /// Also accepted: `full` / `ui` → tui; `repl` / `cli` / `text` / `agent` → terminal.
    pub fn from_env() -> Self {
        Self::parse_env(std::env::var("KAIRO_UI").ok().as_deref())
    }

    pub fn parse_env(raw: Option<&str>) -> Self {
        match raw.map(str::trim).filter(|s| !s.is_empty()) {
            None => Self::Tui,
            Some(v) => match v.to_ascii_lowercase().as_str() {
                "tui" | "full" | "ui" => Self::Tui,
                "terminal" | "repl" | "cli" | "text" | "agent" => Self::Terminal,
                _ => Self::Tui,
            },
        }
    }

    pub fn as_command(self) -> Command {
        match self {
            Self::Tui => Command::Tui,
            Self::Terminal => Command::Agent,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Tui => "tui",
            Self::Terminal => "terminal",
        }
    }
}

/// Parse `argv` (without the program name). Returns `None` when help was printed.
pub fn parse_args(args: &[String]) -> Result<Option<CliArgs>, String> {
    // Bare `kairo` → KAIRO_UI (default tui). Explicit `agent` / `tui` always win.
    if args.is_empty() {
        return Ok(Some(CliArgs {
            command: UiMode::from_env().as_command(),
            workspace: None,
            edit_policy: None,
            output: OutputFormat::Text,
            task: None,
            session: SessionArg::New,
            verbose: false,
            tui_demo: false,
            serve_port: 4317,
            serve_open: true,
        }));
    }

    let first = args[0].as_str();
    if matches!(first, "-h" | "--help" | "help") {
        print_usage();
        return Ok(None);
    }

    let (command, rest) = match first {
        "ask" => (Command::Ask, &args[1..]),
        "agent" => (Command::Agent, &args[1..]),
        "config" => (Command::Config, &args[1..]),
        "health" => (Command::Health, &args[1..]),
        "tui" => (Command::Tui, &args[1..]),
        "serve" => (Command::Serve, &args[1..]),
        // Flags without a subcommand → agent (e.g. `kairo --edit-policy auto`).
        flag if flag.starts_with('-') => (Command::Agent, args),
        other => {
            return Err(format!(
                "unknown subcommand '{other}'. Use: ask | agent | config | health | tui | serve\n\
                 Bare `kairo` uses KAIRO_UI (tui|terminal; default tui).\n\
                 Try: kairo --help"
            ));
        }
    };

    if matches!(command, Command::Serve) {
        return parse_serve_args(rest);
    }

    if matches!(command, Command::Config | Command::Health) {
        if rest.iter().any(|a| matches!(a.as_str(), "-h" | "--help")) {
            print_usage();
            return Ok(None);
        }
        if !rest.is_empty() {
            let name = if matches!(command, Command::Config) {
                "config"
            } else {
                "health"
            };
            return Err(format!("{name} takes no arguments"));
        }
        return Ok(Some(CliArgs {
            command,
            workspace: None,
            edit_policy: None,
            output: OutputFormat::Text,
            task: None,
            session: SessionArg::Ephemeral,
            verbose: false,
            tui_demo: false,
            serve_port: 4317,
            serve_open: true,
        }));
    }

    if matches!(command, Command::Tui) {
        return parse_tui_args(rest);
    }

    let mut workspace: Option<PathBuf> = None;
    let mut edit_policy: Option<EditPolicy> = None;
    let mut output = OutputFormat::Text;
    let mut task: Option<String> = None;
    let mut session = SessionArg::Ephemeral;
    let mut session_explicit = false;
    let mut verbose = false;
    let mut positional: Vec<String> = Vec::new();

    let mut i = 0;
    while i < rest.len() {
        match rest[i].as_str() {
            "-h" | "--help" => {
                print_usage();
                return Ok(None);
            }
            "--workspace" => {
                let path = rest
                    .get(i + 1)
                    .ok_or_else(|| "--workspace requires a path".to_string())?;
                workspace = Some(PathBuf::from(path));
                i += 2;
            }
            "--edit-policy" => {
                let raw = rest
                    .get(i + 1)
                    .ok_or_else(|| "--edit-policy requires confirm|auto|readonly".to_string())?;
                edit_policy = Some(EditPolicy::parse(raw).ok_or_else(|| {
                    format!("invalid --edit-policy '{raw}' (use confirm|auto|readonly)")
                })?);
                i += 2;
            }
            "--output" => {
                let raw = rest
                    .get(i + 1)
                    .ok_or_else(|| "--output requires text|jsonl".to_string())?;
                output = OutputFormat::parse(raw)
                    .ok_or_else(|| format!("invalid --output '{raw}' (use text|jsonl)"))?;
                i += 2;
            }
            "--task" => {
                let text = rest
                    .get(i + 1)
                    .ok_or_else(|| "--task requires a string".to_string())?;
                task = Some(text.clone());
                i += 2;
            }
            "--session" => {
                let id = rest
                    .get(i + 1)
                    .ok_or_else(|| "--session requires an id".to_string())?;
                session = SessionArg::Resume(id.clone());
                session_explicit = true;
                i += 2;
            }
            "--new-session" => {
                session = SessionArg::New;
                session_explicit = true;
                i += 1;
            }
            "--verbose" | "-v" => {
                verbose = true;
                i += 1;
            }
            flag if flag.starts_with('-') => {
                return Err(format!("unknown flag {flag}"));
            }
            _ => {
                positional.push(rest[i].clone());
                i += 1;
            }
        }
    }

    if task.is_none() && !positional.is_empty() {
        task = Some(positional.join(" "));
    } else if task.is_some() && !positional.is_empty() {
        return Err("pass the task with --task or as trailing words, not both".into());
    }

    if matches!(command, Command::Ask) && edit_policy.is_some() {
        // Ask is always read-only; reject a contradictory flag early.
        if edit_policy != Some(EditPolicy::ReadOnly) {
            return Err(
                "ask mode is always read-only; omit --edit-policy (or pass readonly)".into(),
            );
        }
    }

    // Interactive sessions persist by default so /exit can resume later.
    if task.is_none() && !session_explicit {
        session = SessionArg::New;
    }

    Ok(Some(CliArgs {
        command,
        workspace,
        edit_policy,
        output,
        task,
        session,
        verbose,
        tui_demo: false,
        serve_port: 4317,
        serve_open: true,
    }))
}

fn parse_tui_args(rest: &[String]) -> Result<Option<CliArgs>, String> {
    let mut workspace: Option<PathBuf> = None;
    let mut edit_policy: Option<EditPolicy> = None;
    let mut verbose = false;
    let mut tui_demo = false;

    let mut i = 0;
    while i < rest.len() {
        match rest[i].as_str() {
            "-h" | "--help" => {
                print_usage();
                return Ok(None);
            }
            "--demo" => {
                tui_demo = true;
                i += 1;
            }
            "--workspace" => {
                let path = rest
                    .get(i + 1)
                    .ok_or_else(|| "--workspace requires a path".to_string())?;
                workspace = Some(PathBuf::from(path));
                i += 2;
            }
            "--edit-policy" => {
                let raw = rest
                    .get(i + 1)
                    .ok_or_else(|| "--edit-policy requires confirm|auto|readonly".to_string())?;
                edit_policy = Some(EditPolicy::parse(raw).ok_or_else(|| {
                    format!("invalid --edit-policy '{raw}' (use confirm|auto|readonly)")
                })?);
                i += 2;
            }
            "--verbose" | "-v" => {
                verbose = true;
                i += 1;
            }
            flag if flag.starts_with('-') => {
                return Err(format!("unknown tui flag {flag}"));
            }
            other => {
                return Err(format!("tui does not take positional arguments (got '{other}')"));
            }
        }
    }

    Ok(Some(CliArgs {
        command: Command::Tui,
        workspace,
        edit_policy,
        output: OutputFormat::Text,
        task: None,
        session: SessionArg::New,
        verbose,
        tui_demo,
        serve_port: 4317,
        serve_open: true,
    }))
}

fn parse_serve_args(rest: &[String]) -> Result<Option<CliArgs>, String> {
    let mut workspace: Option<PathBuf> = None;
    let mut port: u16 = 4317;
    let mut open = true;

    let mut i = 0;
    while i < rest.len() {
        match rest[i].as_str() {
            "-h" | "--help" => {
                print_usage();
                return Ok(None);
            }
            "--workspace" => {
                let path = rest
                    .get(i + 1)
                    .ok_or_else(|| "--workspace requires a path".to_string())?;
                workspace = Some(PathBuf::from(path));
                i += 2;
            }
            "--port" => {
                let raw = rest
                    .get(i + 1)
                    .ok_or_else(|| "--port requires a number (0 = ephemeral)".to_string())?;
                port = raw.parse::<u16>().map_err(|_| {
                    format!("invalid --port '{raw}' (use 0-65535; 0 picks a free port)")
                })?;
                i += 2;
            }
            "--open" => {
                open = true;
                i += 1;
            }
            "--no-open" => {
                open = false;
                i += 1;
            }
            flag if flag.starts_with('-') => {
                return Err(format!("unknown serve flag {flag}"));
            }
            other => {
                return Err(format!(
                    "serve does not take positional arguments (got '{other}')"
                ));
            }
        }
    }

    Ok(Some(CliArgs {
        command: Command::Serve,
        workspace,
        edit_policy: None,
        output: OutputFormat::Text,
        task: None,
        session: SessionArg::Ephemeral,
        verbose: false,
        tui_demo: false,
        serve_port: port,
        serve_open: open,
    }))
}

impl CliArgs {
    pub fn mode(&self) -> AgentMode {
        match self.command {
            Command::Ask => AgentMode::Ask,
            Command::Agent
            | Command::Config
            | Command::Health
            | Command::Tui
            | Command::Serve => {
                AgentMode::Agent
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(parts: &[&str]) -> Vec<String> {
        parts.iter().map(|s| (*s).to_string()).collect()
    }

    #[test]
    fn bare_invocation_defaults_to_tui() {
        // Don't depend on the process env for the default path — unit-test parse_env.
        assert_eq!(UiMode::parse_env(None), UiMode::Tui);
        assert_eq!(UiMode::parse_env(Some("")), UiMode::Tui);
        assert_eq!(UiMode::parse_env(Some("tui")).as_command(), Command::Tui);
    }

    #[test]
    fn kairo_ui_env_values() {
        assert_eq!(UiMode::parse_env(Some("terminal")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("TERMINAL")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("repl")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("CLI")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("text")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("agent")), UiMode::Terminal);
        assert_eq!(UiMode::parse_env(Some("full")), UiMode::Tui);
        assert_eq!(UiMode::parse_env(Some("ui")), UiMode::Tui);
        assert_eq!(UiMode::parse_env(Some("nope")), UiMode::Tui); // unknown → tui
        assert_eq!(UiMode::Terminal.as_command(), Command::Agent);
        assert_eq!(UiMode::Terminal.as_str(), "terminal");
    }

    #[test]
    fn explicit_agent_subcommand_ignores_ui_preference() {
        let cli = parse_args(&args(&["agent"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Agent);
    }

    #[test]
    fn explicit_tui_subcommand() {
        let cli = parse_args(&args(&["tui"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Tui);
    }

    #[test]
    fn flags_without_subcommand_default_to_agent() {
        let cli = parse_args(&args(&["--edit-policy", "auto"]))
            .unwrap()
            .unwrap();
        assert_eq!(cli.command, Command::Agent);
        assert_eq!(cli.edit_policy, Some(EditPolicy::Auto));
    }

    #[test]
    fn ask_oneshot_positional() {
        let cli = parse_args(&args(&[
            "ask",
            "--workspace",
            "/tmp/repo",
            "where is auth?",
        ]))
        .unwrap()
        .unwrap();
        assert_eq!(cli.command, Command::Ask);
        assert_eq!(cli.task.as_deref(), Some("where is auth?"));
        assert_eq!(cli.session, SessionArg::Ephemeral);
        assert_eq!(cli.mode(), AgentMode::Ask);
    }

    #[test]
    fn agent_interactive_defaults_to_new_session() {
        let cli = parse_args(&args(&["agent", "--workspace", "/tmp/repo"]))
            .unwrap()
            .unwrap();
        assert!(cli.task.is_none());
        assert_eq!(cli.session, SessionArg::New);
        assert_eq!(cli.edit_policy, None);
        assert_eq!(cli.output, OutputFormat::Text);
    }

    #[test]
    fn agent_task_and_jsonl() {
        let cli = parse_args(&args(&[
            "agent",
            "--workspace",
            "/tmp/repo",
            "--edit-policy",
            "auto",
            "--output",
            "jsonl",
            "--task",
            "fix tests",
        ]))
        .unwrap()
        .unwrap();
        assert_eq!(cli.edit_policy, Some(EditPolicy::Auto));
        assert_eq!(cli.output, OutputFormat::Jsonl);
        assert_eq!(cli.task.as_deref(), Some("fix tests"));
        assert_eq!(cli.session, SessionArg::Ephemeral);
    }

    #[test]
    fn config_subcommand() {
        let cli = parse_args(&args(&["config"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Config);
    }

    #[test]
    fn config_rejects_extra_args() {
        let err = parse_args(&args(&["config", "show"])).unwrap_err();
        assert!(err.contains("no arguments"));
    }

    #[test]
    fn health_subcommand() {
        let cli = parse_args(&args(&["health"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Health);
    }

    #[test]
    fn tui_subcommand() {
        let cli = parse_args(&args(&["tui"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Tui);
        assert!(!cli.tui_demo);
    }

    #[test]
    fn tui_demo_flag() {
        let cli = parse_args(&args(&["tui", "--demo"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Tui);
        assert!(cli.tui_demo);
    }

    #[test]
    fn tui_rejects_unknown_flag() {
        let err = parse_args(&args(&["tui", "--task", "x"])).unwrap_err();
        assert!(err.contains("unknown tui flag") || err.contains("positional"));
    }

    #[test]
    fn ask_rejects_auto_edit_policy() {
        let err = parse_args(&args(&[
            "ask",
            "--workspace",
            "/tmp",
            "--edit-policy",
            "auto",
        ]))
        .unwrap_err();
        assert!(err.contains("read-only"));
    }

    #[test]
    fn unknown_subcommand_errors() {
        let err = parse_args(&args(&["run", "--workspace", "/tmp"])).unwrap_err();
        assert!(err.contains("unknown subcommand"));
    }

    #[test]
    fn help_returns_none() {
        assert!(parse_args(&args(&["--help"])).unwrap().is_none());
        assert!(parse_args(&args(&["agent", "--help"])).unwrap().is_none());
    }

    #[test]
    fn resume_session() {
        let cli = parse_args(&args(&[
            "agent",
            "--workspace",
            "/tmp",
            "--session",
            "abc",
            "continue",
        ]))
        .unwrap()
        .unwrap();
        assert_eq!(cli.session, SessionArg::Resume("abc".into()));
    }

    #[test]
    fn verbose_flag() {
        let cli = parse_args(&args(&["ask", "--verbose", "hello"]))
            .unwrap()
            .unwrap();
        assert!(cli.verbose);
        let cli = parse_args(&args(&["agent", "-v", "--task", "x"]))
            .unwrap()
            .unwrap();
        assert!(cli.verbose);
        assert!(!parse_args(&args(&["ask", "hi"])).unwrap().unwrap().verbose);
    }

    #[test]
    fn serve_subcommand_defaults() {
        let cli = parse_args(&args(&["serve"])).unwrap().unwrap();
        assert_eq!(cli.command, Command::Serve);
        assert_eq!(cli.serve_port, 4317);
        assert!(cli.serve_open);
        assert!(cli.workspace.is_none());
        assert!(cli.task.is_none());
    }

    #[test]
    fn serve_flags() {
        let cli = parse_args(&args(&[
            "serve",
            "--workspace",
            "/tmp/repo",
            "--port",
            "0",
            "--no-open",
        ]))
        .unwrap()
        .unwrap();
        assert_eq!(
            cli.workspace.as_deref(),
            Some(std::path::Path::new("/tmp/repo"))
        );
        assert_eq!(cli.serve_port, 0);
        assert!(!cli.serve_open);

        let cli = parse_args(&args(&["serve", "--no-open", "--open"]))
            .unwrap()
            .unwrap();
        assert!(cli.serve_open);
    }

    #[test]
    fn serve_rejects_invalid_input() {
        assert!(parse_args(&args(&["serve", "--port", "70000"]))
            .unwrap_err()
            .contains("invalid --port"));
        assert!(parse_args(&args(&["serve", "--bogus"]))
            .unwrap_err()
            .contains("unknown serve flag"));
        assert!(parse_args(&args(&["serve", "extra"]))
            .unwrap_err()
            .contains("positional"));
    }

    #[test]
    fn serve_help_returns_none() {
        assert!(parse_args(&args(&["serve", "--help"])).unwrap().is_none());
    }
}

//! Session creation behind a trait so HTTP tests can inject a scripted model.

use std::path::PathBuf;
use std::time::Duration;

use crate::api::{AgentConfig, AgentMode, AgentSession, EditPolicy, SessionSource};

/// Failure to open a session, split so routes can return `400` vs `500`.
#[derive(Debug)]
pub enum OpenError {
    /// Bad provider/model/workspace credentials or config.
    InvalidConfig(String),
    /// The runtime could not start.
    Internal(String),
}

/// Everything needed to open one live agent session.
#[derive(Debug, Clone)]
pub struct SessionSpec {
    pub workspace: PathBuf,
    pub mode: AgentMode,
    pub edit_policy: EditPolicy,
    pub model: Option<String>,
    pub source: SessionSource,
    /// Test-only approval timeout override; production leaves this `None`.
    pub approval_timeout: Option<Duration>,
}

/// A session plus the effective model name for the snapshot.
pub struct OpenedSession {
    pub session: AgentSession,
    pub model: String,
}

/// Opens agent sessions. Production uses [`LiveBackend`]; tests inject a mock.
pub trait SessionBackend: Send + Sync {
    fn open(&self, spec: &SessionSpec) -> std::result::Result<OpenedSession, OpenError>;
}

/// Real provider + `SessionManager` persistence.
pub struct LiveBackend;

impl SessionBackend for LiveBackend {
    fn open(&self, spec: &SessionSpec) -> std::result::Result<OpenedSession, OpenError> {
        let mut builder = AgentConfig::builder()
            .workspace(&spec.workspace)
            .mode(spec.mode)
            .edit_policy(spec.edit_policy)
            .session(spec.source.clone());
        if let Some(model) = &spec.model {
            builder = builder.model(model.clone());
        }
        if let Some(timeout) = spec.approval_timeout {
            builder = builder.approval_timeout(timeout);
        }

        let config = builder
            .build()
            .map_err(|error| OpenError::InvalidConfig(format!("{error:#}")))?;
        let model = config.model().to_string();
        let session = AgentSession::open(config)
            .map_err(|error| OpenError::Internal(format!("{error:#}")))?;
        Ok(OpenedSession { session, model })
    }
}

//! Responsive layout helpers for wide / medium / narrow terminals.

use super::composer::{MAX_HEIGHT, MIN_HEIGHT};
use ratatui::layout::{Constraint, Direction, Layout, Rect};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WidthMode {
    /// ≥ 110 columns — conversation + optional rail
    Wide,
    /// 80–109 columns — conversation + narrow rail
    Medium,
    /// < 80 columns — conversation only
    Narrow,
}

impl WidthMode {
    pub fn from_cols(cols: u16) -> Self {
        if cols >= 110 {
            Self::Wide
        } else if cols >= 80 {
            Self::Medium
        } else {
            Self::Narrow
        }
    }

    pub fn rail_width(self) -> u16 {
        match self {
            Self::Wide => 42,
            Self::Medium => 30,
            Self::Narrow => 0,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ShellLayout {
    pub header: Rect,
    pub conversation: Rect,
    /// Optional rail (plan / changes / context).
    pub sidebar: Option<Rect>,
    /// One-column rule between conversation and rail.
    pub divider: Option<Rect>,
    pub composer: Rect,
    pub status: Rect,
    pub width_mode: WidthMode,
}

pub fn compute(area: Rect, composer_height: u16, show_sidebar: bool) -> ShellLayout {
    let width_mode = WidthMode::from_cols(area.width);
    let composer_h = composer_height.clamp(MIN_HEIGHT, MAX_HEIGHT);

    let vertical = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1), // header
            Constraint::Min(5),    // workspace body + inspector
            Constraint::Length(1), // status / hints
        ])
        .split(area);

    let header = vertical[0];
    let body = vertical[1];
    let status = vertical[2];

    let show_rail = show_sidebar && width_mode != WidthMode::Narrow;
    if !show_rail {
        let left = Layout::default()
            .direction(Direction::Vertical)
            .constraints([Constraint::Min(3), Constraint::Length(composer_h)])
            .split(body);
        return ShellLayout {
            header,
            conversation: left[0],
            sidebar: None,
            divider: None,
            composer: left[1],
            status,
            width_mode,
        };
    }

    let side = width_mode.rail_width().min(body.width.saturating_sub(24));
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Min(24),
            Constraint::Length(1),
            Constraint::Length(side),
        ])
        .split(body);
    let left = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Min(3), Constraint::Length(composer_h)])
        .split(cols[0]);

    ShellLayout {
        header,
        conversation: left[0],
        sidebar: Some(cols[2]),
        divider: Some(cols[1]),
        composer: left[1],
        status,
        width_mode,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn width_breakpoints() {
        assert_eq!(WidthMode::from_cols(140), WidthMode::Wide);
        assert_eq!(WidthMode::from_cols(110), WidthMode::Wide);
        assert_eq!(WidthMode::from_cols(109), WidthMode::Medium);
        assert_eq!(WidthMode::from_cols(80), WidthMode::Medium);
        assert_eq!(WidthMode::from_cols(79), WidthMode::Narrow);
    }

    #[test]
    fn narrow_hides_sidebar() {
        let area = Rect::new(0, 0, 60, 30);
        let layout = compute(area, 4, true);
        assert!(layout.sidebar.is_none());
        assert!(layout.divider.is_none());
    }

    #[test]
    fn wide_shows_sidebar() {
        let area = Rect::new(0, 0, 140, 40);
        let layout = compute(area, 4, true);
        let side = layout.sidebar.expect("sidebar");
        assert!(layout.divider.is_some());
        assert!(side.width >= 24);
        assert_eq!(
            layout.composer.y,
            layout.conversation.y + layout.conversation.height
        );
    }

    #[test]
    fn sidebar_is_optional() {
        let area = Rect::new(0, 0, 140, 40);
        let layout = compute(area, 4, false);
        assert!(layout.sidebar.is_none());
        assert_eq!(layout.conversation.width, area.width);
    }
}

//! Quiet, modern palette for the TUI.
//!
//! One accent, neutral chrome, semantic green/red only for outcomes. Body text
//! uses the terminal's default foreground so Kairo inherits the user's theme.

use ratatui::style::{Color, Modifier, Style};

const ACCENT: Color = Color::Rgb(185, 168, 255);
const MUTED: Color = Color::Rgb(168, 168, 179);
const DIM: Color = Color::Rgb(128, 128, 143);
const RULE: Color = Color::Rgb(58, 58, 68);
const SUCCESS: Color = Color::Rgb(126, 224, 195);
const DANGER: Color = Color::Rgb(240, 154, 154);
const CODE_BG: Color = Color::Rgb(18, 18, 22);

/// Brand / active / links.
pub fn accent() -> Style {
    Style::default().fg(ACCENT)
}

pub fn accent_bold() -> Style {
    accent().add_modifier(Modifier::BOLD)
}

/// Secondary text, labels, metadata.
pub fn muted() -> Style {
    Style::default().fg(MUTED)
}

pub fn muted_dim() -> Style {
    Style::default().fg(DIM)
}

/// Primary reading text.
pub fn body() -> Style {
    Style::default()
}

/// Straight rules and dividers.
pub fn rule() -> Style {
    Style::default().fg(RULE)
}

/// Box borders.
pub fn border() -> Style {
    rule()
}

pub fn border_focus() -> Style {
    accent()
}

/// Outcome colors.
pub fn success() -> Style {
    Style::default().fg(SUCCESS)
}

pub fn danger() -> Style {
    Style::default().fg(DANGER)
}

/// Inline code / fenced code.
pub fn inline_code() -> Style {
    Style::default().fg(ACCENT)
}

pub fn code() -> Style {
    Style::default().fg(Color::Rgb(210, 214, 222)).bg(CODE_BG)
}

/// Active Ask chip (cool / read-only).
pub fn mode_ask_active() -> Style {
    Style::default()
        .fg(Color::Rgb(14, 16, 20))
        .bg(ACCENT)
        .add_modifier(Modifier::BOLD)
}

/// Active Agent chip (same accent; mode is carried by the label, not color).
pub fn mode_agent_active() -> Style {
    mode_ask_active()
}

pub fn mode_inactive() -> Style {
    Style::default().fg(DIM)
}

pub fn welcome_bg() -> Style {
    Style::default().bg(Color::Rgb(9, 9, 11))
}

/// Slightly raised surface for headers and composer chrome.
pub fn surface() -> Style {
    Style::default().bg(Color::Rgb(14, 14, 17))
}

/// Solid backing for floating overlays.
pub fn overlay_bg() -> Style {
    Style::default().bg(Color::Rgb(18, 18, 22))
}

/// A small accent marker used next to the wordmark.
pub fn logo() -> Style {
    Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)
}

/// Active sidebar tab.
pub fn tab_active() -> Style {
    accent_bold()
}

pub fn tab_inactive() -> Style {
    muted_dim()
}

/// Inset content so it does not sit on the border line.
pub fn pad(area: ratatui::layout::Rect, horizontal: u16, vertical: u16) -> ratatui::layout::Rect {
    let h = horizontal.min(area.width / 2);
    let v = vertical.min(area.height / 2);
    ratatui::layout::Rect {
        x: area.x.saturating_add(h),
        y: area.y.saturating_add(v),
        width: area.width.saturating_sub(h.saturating_mul(2)),
        height: area.height.saturating_sub(v.saturating_mul(2)),
    }
}

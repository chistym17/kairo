//! Rendering for the responsive TUI shell.
//!
//! Visual language: chat-first, borderless conversation, one accent, and a
//! compact footer. The result should feel like a quiet terminal assistant, not
//! a dashboard.

use ratatui::layout::{Alignment, Constraint, Direction, Layout, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, BorderType, Borders, Clear, Paragraph, Wrap};
use ratatui::Frame;

use super::app::{App, PlanStepStatus, Screen, SidebarTab, TimelineItem};
use super::feed::spinner_glyph;
use super::layout::{self, WidthMode};
use super::overlay::{DiffLineKind, Overlay};
use super::screens::{self, relative_time};
use super::theme;

pub fn render(frame: &mut Frame, app: &mut App) {
    match app.screen {
        Screen::Welcome => {
            render_welcome(frame, frame.area(), app);
            return;
        }
        Screen::Sessions => {
            render_sessions(frame, frame.area(), app);
            return;
        }
        Screen::Session => {}
    }

    // Grow/shrink the composer from content before computing layout.
    let width_guess = frame.area().width.saturating_mul(72) / 100;
    app.composer.reflow(width_guess.saturating_sub(8).max(20));

    let area = frame.area();
    // The rail is part of the workspace identity: keep it stable across a run.
    // Narrow terminals drop it automatically in `layout::compute`.
    let shell = layout::compute(area, app.composer.height, true);

    render_header(frame, shell.header, app);
    render_conversation(frame, shell.conversation, app);

    if let (Some(side), Some(divider)) = (shell.sidebar, shell.divider) {
        render_divider(frame, divider);
        render_sidebar(frame, side, app, shell.width_mode);
    }

    render_composer(frame, shell.composer, app);
    render_status(frame, shell.status, app, shell.width_mode);

    if app.overlay.is_some() {
        dim_background(frame, area);
        render_overlay(frame, area, app);
    }
}

/// Dim everything behind a floating overlay so the modal reads as the focus.
fn dim_background(frame: &mut Frame, area: Rect) {
    let buf = frame.buffer_mut();
    for y in area.top()..area.bottom() {
        for x in area.left()..area.right() {
            buf[(x, y)].modifier.insert(Modifier::DIM);
        }
    }
}

fn render_header(frame: &mut Frame, area: Rect, app: &App) {
    let right_w = (area.width / 2).min(46);
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Min(10), Constraint::Length(right_w)])
        .split(area);

    let left = Line::from(vec![
        Span::styled(
            format!(" {}", app.header.brand.to_ascii_lowercase()),
            theme::accent_bold(),
        ),
        Span::styled(format!("  {}", app.header.workspace), theme::muted()),
    ]);
    let mut right_spans = vec![
        Span::styled(
            app.header.mode.as_str().to_ascii_lowercase(),
            theme::accent(),
        ),
        Span::styled(format!("  ·  {}", app.header.model), theme::muted()),
    ];
    if area.width >= 110 {
        right_spans.push(Span::styled(
            format!("  ·  {}", app.header.edit_policy.to_ascii_lowercase()),
            theme::muted_dim(),
        ));
    }
    let right = Line::from(right_spans);

    frame.render_widget(Paragraph::new(left), cols[0]);
    frame.render_widget(Paragraph::new(right).alignment(Alignment::Right), cols[1]);
}

fn render_divider(frame: &mut Frame, area: Rect) {
    let rows = vec![Line::from(Span::styled("│", theme::rule())); area.height as usize];
    frame.render_widget(Paragraph::new(rows), area);
}

fn render_conversation(frame: &mut Frame, area: Rect, app: &mut App) {
    let inner = theme::pad(area, 2, 1);
    frame.render_widget(Clear, inner);

    let width = inner.width.max(1) as usize;
    let mut lines: Vec<Line> = Vec::new();

    for item in &app.conversation.items {
        match item {
            TimelineItem::User(text) => {
                push_user(&mut lines, text, width);
                lines.push(Line::from(""));
            }
            TimelineItem::Assistant(text) => {
                push_markdown(&mut lines, text, width);
                lines.push(Line::from(""));
            }
            TimelineItem::ResultCard {
                title,
                summary,
                changed,
                verification,
                footer,
            } => {
                push_result_card(
                    &mut lines,
                    width,
                    title,
                    summary,
                    changed,
                    verification,
                    footer,
                );
                lines.push(Line::from(""));
            }
        }
    }

    // Live run activity. Timeline activity items are only used by the static
    // demo; live sessions stream milestones into `app.run`.
    if app.run.busy || !app.run.milestones.is_empty() || app.run.current.is_some() {
        for row in &app.run.milestones {
            push_activity(&mut lines, row, width);
        }
        if let Some(current) = &app.run.current {
            lines.push(Line::from(vec![
                Span::styled(
                    format!("{} ", spinner_glyph(app.run.spinner_frame)),
                    theme::accent(),
                ),
                Span::styled(current.clone(), theme::accent()),
            ]));
        }
        lines.push(Line::from(""));
    }

    let total = lines.len() as u16;
    let viewport = inner.height;
    // Short transcripts sit at the bottom, next to the composer.
    let top_pad = viewport.saturating_sub(total) as usize;
    if top_pad > 0 {
        let mut padded: Vec<Line> = (0..top_pad).map(|_| Line::from("")).collect();
        padded.extend(lines);
        lines = padded;
    }

    let total = lines.len() as u16;
    let max_scroll = total.saturating_sub(viewport);
    app.conversation.last_rows = total;
    app.conversation.last_viewport = viewport;
    if app.conversation.follow_tail {
        app.conversation.scroll = max_scroll;
    } else {
        app.conversation.scroll = app.conversation.scroll.min(max_scroll);
    }

    frame.render_widget(
        // Hard-wrapped above; disable soft-wrap so row counts match scroll math.
        Paragraph::new(lines).scroll((app.conversation.scroll, 0)),
        inner,
    );
}

// ── message rendering ──────────────────────────────────────────────────────

fn push_user(lines: &mut Vec<Line>, text: &str, width: usize) {
    let body_w = width.saturating_sub(2).max(1);
    for (i, paragraph) in text.split('\n').enumerate() {
        if paragraph.is_empty() {
            lines.push(Line::from(""));
            continue;
        }
        for (j, chunk) in wrap_paragraph(paragraph, body_w).into_iter().enumerate() {
            let prefix = if i == 0 && j == 0 { "› " } else { "  " };
            lines.push(Line::from(vec![
                Span::styled(prefix, theme::accent_bold()),
                Span::styled(chunk, theme::body()),
            ]));
        }
    }
}

fn push_markdown(lines: &mut Vec<Line>, text: &str, width: usize) {
    let mut in_code = false;
    for raw in text.split('\n') {
        let trimmed = raw.trim_start();

        if trimmed.starts_with("```") {
            in_code = !in_code;
            if in_code {
                let lang = trimmed.trim_start_matches("```").trim();
                if !lang.is_empty() {
                    lines.push(Line::from(Span::styled(
                        format!("  {lang}"),
                        theme::muted_dim(),
                    )));
                }
            } else {
                lines.push(Line::from(""));
            }
            continue;
        }

        if in_code {
            push_code(lines, raw, width);
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix("### ") {
            push_wrapped(lines, rest, theme::accent_bold(), width);
        } else if let Some(rest) = trimmed.strip_prefix("## ") {
            push_wrapped(lines, rest, theme::accent_bold(), width);
        } else if let Some(rest) = trimmed.strip_prefix("# ") {
            push_wrapped(lines, rest, theme::accent_bold(), width);
        } else if let Some(rest) = trimmed
            .strip_prefix("- ")
            .or_else(|| trimmed.strip_prefix("* "))
        {
            push_inline(lines, rest, theme::body(), width, "  • ");
        } else if let Some(rest) = trimmed.strip_prefix("> ") {
            push_inline(lines, rest, theme::muted(), width, "  │ ");
        } else {
            push_inline(lines, raw, theme::body(), width, "");
        }
    }
}

fn push_code(lines: &mut Vec<Line>, raw: &str, width: usize) {
    let body_w = width.saturating_sub(4).max(1);
    for chunk in wrap_code(raw, body_w) {
        lines.push(Line::from(vec![
            Span::styled("  │ ", theme::rule()),
            Span::styled(chunk, theme::code()),
        ]));
    }
}

fn push_activity(lines: &mut Vec<Line>, row: &str, width: usize) {
    let mut body: Vec<Line> = Vec::new();
    push_wrapped(&mut body, row, theme::muted(), width);

    for (i, line) in body.into_iter().enumerate() {
        let text = line_text(&line);
        if i == 0 {
            if let Some(rest) = text.strip_prefix('✓') {
                lines.push(Line::from(vec![
                    Span::styled("✓", theme::success()),
                    Span::styled(rest.to_string(), theme::muted()),
                ]));
                continue;
            }
            if let Some(rest) = text.strip_prefix('✗') {
                lines.push(Line::from(vec![
                    Span::styled("✗", theme::danger()),
                    Span::styled(rest.to_string(), theme::muted()),
                ]));
                continue;
            }
        }
        lines.push(Line::from(Span::styled(text, theme::muted())));
    }
}

fn push_result_card(
    lines: &mut Vec<Line>,
    width: usize,
    title: &str,
    summary: &str,
    changed: &[String],
    verification: &[String],
    footer: &str,
) {
    let title = truncate_str(title, width.saturating_sub(6));
    let used = 2 + title.chars().count() + 1;
    let rest = width.saturating_sub(used);
    lines.push(Line::from(vec![
        Span::styled("─ ", theme::rule()),
        Span::styled(title, theme::accent_bold()),
        Span::styled(format!(" {}", "─".repeat(rest)), theme::rule()),
    ]));
    lines.push(Line::from(""));

    push_inline(lines, summary, theme::body(), width, "");

    if !changed.is_empty() {
        lines.push(Line::from(""));
        lines.push(Line::from(Span::styled("  changed", theme::muted())));
        for c in changed {
            push_inline(lines, c, theme::body(), width, "    ");
        }
    }

    if !verification.is_empty() {
        lines.push(Line::from(""));
        lines.push(Line::from(Span::styled("  verified", theme::muted())));
        for v in verification {
            push_activity(lines, v, width);
        }
    }

    lines.push(Line::from(""));
    lines.push(Line::from(Span::styled(
        footer.to_string(),
        theme::muted_dim(),
    )));
}

fn push_inline(lines: &mut Vec<Line>, text: &str, base: Style, width: usize, prefix: &str) {
    let prefix_cols = prefix.chars().count();
    let body_w = width.saturating_sub(prefix_cols).max(1);

    for paragraph in text.split('\n') {
        if paragraph.is_empty() {
            lines.push(Line::from(""));
            continue;
        }
        for chunk in wrap_paragraph(paragraph, body_w) {
            let mut spans = Vec::new();
            if !prefix.is_empty() {
                spans.push(Span::styled(prefix.to_string(), theme::rule()));
            }
            spans.extend(inline_spans(&chunk, base));
            lines.push(Line::from(spans));
        }
    }
}

fn inline_spans(text: &str, base: Style) -> Vec<Span<'static>> {
    let mut spans = Vec::new();
    let mut buf = String::new();
    let mut in_code = false;
    let mut bold = false;
    let mut chars = text.chars().peekable();

    while let Some(ch) = chars.next() {
        if ch == '`' {
            flush_inline(&mut spans, &mut buf, base, in_code, bold);
            in_code = !in_code;
        } else if ch == '*' && chars.peek() == Some(&'*') {
            chars.next();
            flush_inline(&mut spans, &mut buf, base, in_code, bold);
            bold = !bold;
        } else {
            buf.push(ch);
        }
    }
    flush_inline(&mut spans, &mut buf, base, in_code, bold);

    if spans.is_empty() {
        spans.push(Span::styled(String::new(), base));
    }
    spans
}

fn flush_inline(
    spans: &mut Vec<Span<'static>>,
    buf: &mut String,
    base: Style,
    in_code: bool,
    bold: bool,
) {
    if buf.is_empty() {
        return;
    }
    let style = if in_code {
        theme::inline_code()
    } else if bold {
        base.add_modifier(Modifier::BOLD)
    } else {
        base
    };
    spans.push(Span::styled(std::mem::take(buf), style));
}

// ── sidebar rail ───────────────────────────────────────────────────────────

fn render_sidebar(frame: &mut Frame, area: Rect, app: &App, _mode: WidthMode) {
    let inner = theme::pad(area, 2, 1);
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1),
            Constraint::Length(1),
            Constraint::Min(1),
        ])
        .split(inner);

    let tabs = if app.header.mode.is_ask() {
        Line::from(Span::styled("info", theme::tab_active()))
    } else {
        tab_line(app.sidebar.tab)
    };
    frame.render_widget(Paragraph::new(tabs), rows[0]);
    frame.render_widget(
        Paragraph::new(Line::from(Span::styled(
            "─".repeat(rows[1].width as usize),
            theme::rule(),
        ))),
        rows[1],
    );

    let body = if app.header.mode.is_ask() {
        render_context_lines(app)
    } else {
        match app.sidebar.tab {
            SidebarTab::Plan => render_plan_lines(app),
            SidebarTab::Changes => render_changes_lines(app),
            SidebarTab::Context => render_context_lines(app),
        }
    };

    frame.render_widget(Paragraph::new(body).wrap(Wrap { trim: false }), rows[2]);
}

fn tab_line(active: SidebarTab) -> Line<'static> {
    let mut spans = Vec::new();
    for (i, tab) in SidebarTab::ALL.iter().enumerate() {
        if i > 0 {
            spans.push(Span::styled("  ", theme::muted()));
        }
        let label = tab.title().to_ascii_lowercase();
        if *tab == active {
            spans.push(Span::styled(label, theme::tab_active()));
        } else {
            spans.push(Span::styled(label, theme::tab_inactive()));
        }
    }
    Line::from(spans)
}

fn render_plan_lines(app: &App) -> Vec<Line<'static>> {
    if app.sidebar.plan_steps.is_empty() {
        return vec![Line::from(Span::styled("no plan yet", theme::muted_dim()))];
    }

    let mut lines = vec![
        Line::from(vec![
            Span::styled("plan", theme::muted()),
            Span::styled(
                format!("  {}/{}", app.sidebar.plan_done, app.sidebar.plan_total),
                theme::muted_dim(),
            ),
        ]),
        Line::from(""),
    ];

    for step in &app.sidebar.plan_steps {
        let (mark, mark_style, text_style) = match step.status {
            PlanStepStatus::Done => ("✓", theme::success(), theme::muted()),
            PlanStepStatus::Active => ("●", theme::accent_bold(), theme::body()),
            PlanStepStatus::Todo => ("○", theme::muted_dim(), theme::muted_dim()),
        };
        lines.push(Line::from(vec![
            Span::styled(format!("{mark} "), mark_style),
            Span::styled(step.text.clone(), text_style),
        ]));
    }
    lines
}

fn render_changes_lines(app: &App) -> Vec<Line<'static>> {
    let mut lines = vec![
        Line::from(Span::styled("changes", theme::muted())),
        Line::from(""),
    ];

    if app.sidebar.changes.is_empty() {
        lines.push(Line::from(Span::styled(
            "no file changes yet",
            theme::muted_dim(),
        )));
        return lines;
    }

    for (i, change) in app.sidebar.changes.iter().enumerate() {
        let selected = i == app.sidebar.selected_change;
        let (marker, style) = if selected {
            ("› ", theme::accent_bold())
        } else {
            ("  ", theme::body())
        };
        lines.push(Line::from(vec![
            Span::styled(marker, theme::accent()),
            Span::styled(change.path.clone(), style),
        ]));
        lines.push(Line::from(vec![
            Span::styled("    ", theme::muted()),
            Span::styled(change.stats.clone(), theme::muted_dim()),
        ]));
    }
    lines.push(Line::from(""));
    lines.push(Line::from(Span::styled(
        "enter opens diff",
        theme::muted_dim(),
    )));
    lines
}

fn render_context_lines(app: &App) -> Vec<Line<'static>> {
    let s = &app.sidebar.session;
    vec![
        Line::from(Span::styled("session", theme::muted())),
        Line::from(""),
        kv("mode", &s.mode),
        kv("model", &s.model),
        kv("workspace", &s.workspace),
        kv("tokens", &s.tokens),
        kv("elapsed", &s.elapsed),
    ]
}

fn kv(key: &str, value: &str) -> Line<'static> {
    Line::from(vec![
        Span::styled(format!("{key:<10}"), theme::muted_dim()),
        Span::styled(value.to_string(), theme::body()),
    ])
}

// ── composer + footer ──────────────────────────────────────────────────────

fn render_composer(frame: &mut Frame, area: Rect, app: &App) {
    let border = if app.run.busy {
        theme::border()
    } else {
        theme::border_focus()
    };
    let block = Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(border);
    let inner = theme::pad(block.inner(area), 1, 0);

    frame.render_widget(Clear, area);
    frame.render_widget(block, area);

    // Prompt gutter keeps cursor math independent of the `›` marker.
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Length(2), Constraint::Min(1)])
        .split(inner);

    let prompt_style = if app.run.busy {
        theme::muted_dim()
    } else {
        theme::accent()
    };
    frame.render_widget(Paragraph::new("›").style(prompt_style), cols[0]);

    if app.run.busy {
        frame.render_widget(
            Paragraph::new(Span::styled("working…", theme::muted_dim())),
            cols[1],
        );
        return;
    }

    if app.composer.text.is_empty() {
        frame.render_widget(
            Paragraph::new(Span::styled(
                app.composer.placeholder.clone(),
                theme::muted_dim(),
            )),
            cols[1],
        );
        frame.set_cursor_position((cols[1].x, cols[1].y));
        return;
    }

    let scroll = app.composer.scroll as u16;
    frame.render_widget(
        Paragraph::new(app.composer.text.as_str())
            .style(theme::body())
            .wrap(Wrap { trim: false })
            .scroll((scroll, 0)),
        cols[1],
    );

    let (row, col) = app.composer.cursor_row_col(cols[1].width.max(1));
    let screen_row = row.saturating_sub(app.composer.scroll);
    let x = cols[1]
        .x
        .saturating_add(col as u16)
        .min(cols[1].x.saturating_add(cols[1].width.saturating_sub(1)));
    let y = cols[1]
        .y
        .saturating_add(screen_row as u16)
        .min(cols[1].y.saturating_add(cols[1].height.saturating_sub(1)));
    frame.set_cursor_position((x, y));
}

fn render_status(frame: &mut Frame, area: Rect, app: &mut App, _mode: WidthMode) {
    let right_w = if area.width >= 80 { 24 } else { 0 };
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Min(10), Constraint::Length(right_w)])
        .split(area);

    let ask_active = app.header.mode.is_ask();
    let agent_active = app.header.mode.is_agent();
    let ask_style = if ask_active {
        theme::mode_ask_active()
    } else {
        theme::mode_inactive()
    };
    let agent_style = if agent_active {
        theme::mode_agent_active()
    } else {
        theme::mode_inactive()
    };

    let mut spans = vec![
        Span::styled(" ask ", ask_style),
        Span::raw(" "),
        Span::styled(" agent ", agent_style),
        Span::styled("   ", theme::muted()),
        Span::styled(app.status.hint.clone(), theme::muted_dim()),
    ];
    // Keep the line from looking truncated when a long hint is present.
    if app.status.hint.chars().count() > 46 {
        spans.pop();
        spans.push(Span::styled(
            truncate_str(&app.status.hint, 46),
            theme::muted_dim(),
        ));
    }

    frame.render_widget(Paragraph::new(Line::from(spans)), cols[0]);

    if right_w > 0 {
        let has_stats = app.sidebar.session.tokens != "—" || app.sidebar.session.elapsed != "—";
        if has_stats {
            let right = format!(
                "{} tok · {} ",
                app.sidebar.session.tokens, app.sidebar.session.elapsed
            );
            frame.render_widget(
                Paragraph::new(right)
                    .alignment(Alignment::Right)
                    .style(theme::muted_dim()),
                cols[1],
            );
        }
    }

    // Click targets for the mode chips.
    let ask_x = area.x;
    let agent_x = ask_x.saturating_add(5).saturating_add(1);
    app.mode_bar_hits = super::app::ModeBarHits {
        ask: Rect {
            x: ask_x,
            y: area.y,
            width: 5,
            height: area.height.max(1),
        },
        agent: Rect {
            x: agent_x,
            y: area.y,
            width: 7,
            height: area.height.max(1),
        },
    };
}

// ── welcome / sessions ─────────────────────────────────────────────────────

fn render_welcome(frame: &mut Frame, area: Rect, app: &App) {
    frame.render_widget(Block::default().style(theme::welcome_bg()), area);

    let w = area.width.saturating_sub(4).min(64).max(20);
    let h = area.height.saturating_sub(2).min(18).max(8);
    let x = area.x + area.width.saturating_sub(w) / 2;
    let y = area.y + area.height.saturating_sub(h) / 2;
    let content = Rect::new(x, y, w, h);

    let wc = &app.welcome;
    let ask_on = wc.preferred_mode.is_ask();

    let mut body: Vec<Line> = Vec::new();
    body.push(Line::from(vec![
        Span::styled("◆ ", theme::logo()),
        Span::styled("kairo", theme::accent_bold()),
    ]));
    body.push(Line::from(Span::styled(
        "a coding agent for your terminal",
        theme::muted(),
    )));
    body.push(Line::from(""));
    body.push(Line::from(Span::styled(
        wc.workspace_display.clone(),
        theme::body(),
    )));
    body.push(Line::from(Span::styled(
        format!("{}  ·  {}  ·  {}", wc.provider, wc.model, wc.edit_policy),
        theme::muted_dim(),
    )));
    body.push(Line::from(""));
    body.push(Line::from(vec![
        Span::styled(
            " ask ",
            if ask_on {
                theme::mode_ask_active()
            } else {
                theme::mode_inactive()
            },
        ),
        Span::raw(" "),
        Span::styled(
            " agent ",
            if ask_on {
                theme::mode_inactive()
            } else {
                theme::mode_agent_active()
            },
        ),
        Span::styled("   tab to switch", theme::muted_dim()),
    ]));
    body.push(Line::from(""));
    body.push(Line::from(vec![
        key("enter"),
        Span::styled(" start    ", theme::muted()),
        key("s"),
        Span::styled(" sessions    ", theme::muted()),
        key("m"),
        Span::styled(" model    ", theme::muted()),
        key("q"),
        Span::styled(" quit", theme::muted()),
    ]));
    body.push(Line::from(""));
    body.push(Line::from(Span::styled(
        if ask_on {
            "read-only answers from your repository"
        } else {
            "edits with approval, then verification"
        },
        theme::muted_dim(),
    )));

    if let Some(msg) = &wc.message {
        body.push(Line::from(""));
        body.push(Line::from(Span::styled(msg.clone(), theme::accent())));
    }

    let top_pad = content.height.saturating_sub(body.len() as u16) / 2;
    let mut lines: Vec<Line> = (0..top_pad).map(|_| Line::from("")).collect();
    lines.extend(body);

    frame.render_widget(Paragraph::new(lines).alignment(Alignment::Center), content);

    if let Some(Overlay::ModelPicker(view)) = app.overlay.as_ref() {
        render_model_picker(frame, area, view);
    }
}

fn render_sessions(frame: &mut Frame, area: Rect, app: &App) {
    let inner = theme::pad(area, 2, 1);
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1),
            Constraint::Length(1),
            Constraint::Min(1),
            Constraint::Length(1),
        ])
        .split(inner);

    frame.render_widget(
        Paragraph::new(Line::from(vec![
            Span::styled("sessions", theme::accent_bold()),
            Span::styled(
                format!("  {}", app.welcome.workspace_display),
                theme::muted(),
            ),
        ])),
        rows[0],
    );
    frame.render_widget(
        Paragraph::new(Line::from(Span::styled(
            "─".repeat(rows[1].width as usize),
            theme::rule(),
        ))),
        rows[1],
    );

    if app.sessions.entries.is_empty() {
        frame.render_widget(
            Paragraph::new(Span::styled(
                "no saved sessions for this workspace yet",
                theme::muted_dim(),
            )),
            rows[2],
        );
        frame.render_widget(
            Paragraph::new(Span::styled("n new · esc back", theme::muted_dim())),
            rows[3],
        );
        return;
    }

    let groups = screens::group_sessions(&app.sessions.entries);
    let mut lines: Vec<Line> = Vec::new();
    let mut selected_line = 0u16;
    for group in &groups {
        if !lines.is_empty() {
            lines.push(Line::from(""));
        }
        lines.push(Line::from(Span::styled(
            group.label.to_ascii_lowercase(),
            theme::muted_dim(),
        )));
        for &idx in &group.indices {
            let entry = &app.sessions.entries[idx];
            let selected = idx == app.sessions.selected;
            let (marker, style) = if selected {
                ("› ", theme::accent_bold())
            } else {
                ("  ", theme::body())
            };
            let meta = format!(
                "{} · {} file{} · {}",
                entry.status,
                entry.file_count,
                if entry.file_count == 1 { "" } else { "s" },
                relative_time(&entry.updated_at),
            );
            let title_w = rows[2]
                .width
                .saturating_sub(meta.chars().count() as u16 + 8) as usize;
            if selected {
                selected_line = lines.len() as u16;
            }
            lines.push(Line::from(vec![
                Span::styled(marker, theme::accent()),
                Span::styled(truncate_pad(&entry.title, title_w.max(12)), style),
                Span::styled(format!("  {meta}"), theme::muted_dim()),
            ]));
        }
    }

    let scroll = selected_line.saturating_sub(rows[2].height / 2);
    frame.render_widget(
        Paragraph::new(lines)
            .wrap(Wrap { trim: false })
            .scroll((scroll, 0)),
        rows[2],
    );
    frame.render_widget(
        Paragraph::new(Span::styled(
            "↑↓ select · enter resume · n new · esc back",
            theme::muted_dim(),
        )),
        rows[3],
    );
}

// ── overlays ───────────────────────────────────────────────────────────────

fn render_overlay(frame: &mut Frame, area: Rect, app: &App) {
    match app.overlay.as_ref() {
        Some(Overlay::Approval(view)) => render_approval_modal(frame, area, view),
        Some(Overlay::Diff(view)) => render_diff_modal(frame, area, view),
        Some(Overlay::Help) => render_help_modal(frame, area),
        Some(Overlay::ModelPicker(view)) => render_model_picker(frame, area, view),
        None => {}
    }
}

fn render_approval_modal(frame: &mut Frame, area: Rect, view: &super::overlay::ApprovalView) {
    let popup = centered_rect(64, 58, area);
    let inner = modal_frame(frame, popup, "approval required");

    let req = &view.request;
    let kind = match req.kind {
        crate::api::ApprovalKind::FileEdit => "file edit",
        crate::api::ApprovalKind::Destructive => "destructive",
        crate::api::ApprovalKind::ExternalEffect => "external effect",
    };

    let mut lines = vec![
        Line::from(Span::styled(req.summary.clone(), theme::accent_bold())),
        Line::from(Span::styled(kind, theme::muted_dim())),
        Line::from(""),
    ];
    if !req.reason.is_empty() {
        push_inline(
            &mut lines,
            &req.reason,
            theme::muted(),
            inner.width as usize,
            "",
        );
        lines.push(Line::from(""));
    }
    for path in &req.paths {
        lines.push(Line::from(vec![
            Span::styled("  ", theme::muted()),
            Span::styled(path.display().to_string(), theme::body()),
        ]));
    }
    if req.paths.is_empty() {
        lines.push(Line::from(Span::styled(
            "(no paths listed)",
            theme::muted_dim(),
        )));
    }

    lines.push(Line::from(""));
    lines.push(Line::from(vec![
        Span::styled("a", theme::accent_bold()),
        Span::styled(" approve once   ", theme::muted()),
        Span::styled("t", theme::accent_bold()),
        Span::styled(" approve for task   ", theme::muted()),
        Span::styled("r", theme::accent_bold()),
        Span::styled(" reject", theme::muted()),
    ]));
    lines.push(Line::from(vec![
        Span::styled("d", theme::accent_bold()),
        Span::styled(" view diff", theme::muted()),
    ]));

    frame.render_widget(Paragraph::new(lines).wrap(Wrap { trim: false }), inner);
}

fn render_diff_modal(frame: &mut Frame, area: Rect, view: &super::overlay::DiffView) {
    let popup = centered_rect(96, 88, area);
    let inner = modal_frame(frame, popup, &view.title);

    let lines: Vec<Line> = view
        .lines
        .iter()
        .map(|line| {
            let style = match line.kind {
                DiffLineKind::Add => theme::success(),
                DiffLineKind::Delete => theme::danger(),
                DiffLineKind::Meta => theme::muted_dim(),
                DiffLineKind::Context => theme::body(),
            };
            Line::from(Span::styled(line.text.clone(), style))
        })
        .collect();

    let body = Rect {
        height: inner.height.saturating_sub(1),
        ..inner
    };
    frame.render_widget(
        Paragraph::new(lines)
            .wrap(Wrap { trim: false })
            .scroll((view.scroll, 0)),
        body,
    );
    frame.render_widget(
        Paragraph::new(Span::styled("↑↓ scroll · esc close", theme::muted_dim()))
            .alignment(Alignment::Right),
        Rect {
            x: inner.x,
            y: inner.y.saturating_add(inner.height.saturating_sub(1)),
            width: inner.width,
            height: 1,
        },
    );
}

fn render_help_modal(frame: &mut Frame, area: Rect) {
    let popup = centered_rect(52, 62, area);
    let inner = modal_frame(frame, popup, "keys");

    let rows = [
        ("enter", "send"),
        ("shift+enter", "newline"),
        ("tab", "ask / agent"),
        ("esc", "cancel · leave"),
        ("ctrl+p", "plan"),
        ("ctrl+d", "changes"),
        ("ctrl+i", "context"),
        ("a t r d", "approve · task · reject · diff"),
    ];
    let mut lines = Vec::new();
    for (key, action) in rows {
        lines.push(Line::from(vec![
            Span::styled(format!("{key:<12}"), theme::accent()),
            Span::styled(action, theme::muted()),
        ]));
    }
    lines.push(Line::from(""));
    lines.push(Line::from(Span::styled("esc close", theme::muted_dim())));

    frame.render_widget(Paragraph::new(lines), inner);
}

fn render_model_picker(frame: &mut Frame, area: Rect, view: &super::overlay::ModelPickerView) {
    let popup = centered_rect(48, 56, area);
    let inner = modal_frame(frame, popup, "model");

    let mut lines = vec![
        Line::from(Span::styled(
            format!("provider  {}", view.provider_id),
            theme::muted_dim(),
        )),
        Line::from(""),
    ];
    for (i, model) in view.models.iter().enumerate() {
        let selected = i == view.selected;
        if selected {
            lines.push(Line::from(vec![
                Span::styled("› ", theme::accent_bold()),
                Span::styled(model.clone(), theme::accent_bold()),
            ]));
        } else {
            lines.push(Line::from(vec![
                Span::styled("  ", theme::muted()),
                Span::styled(model.clone(), theme::body()),
            ]));
        }
    }
    lines.push(Line::from(""));
    lines.push(Line::from(Span::styled(
        "enter save · esc cancel",
        theme::muted_dim(),
    )));

    frame.render_widget(Paragraph::new(lines), inner);
}

fn modal_frame(frame: &mut Frame, popup: Rect, title: &str) -> Rect {
    frame.render_widget(Clear, popup);
    let block = Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(theme::border_focus())
        .style(theme::overlay_bg())
        .title(Span::styled(format!(" {title} "), theme::accent_bold()));
    let inner = theme::pad(block.inner(popup), 2, 1);
    frame.render_widget(block, popup);
    inner
}

// ── helpers ────────────────────────────────────────────────────────────────

fn key(k: &str) -> Span<'static> {
    Span::styled(k.to_string(), theme::accent_bold())
}

fn line_text(line: &Line) -> String {
    line.spans.iter().map(|s| s.content.as_ref()).collect()
}

fn wrap_paragraph(paragraph: &str, width: usize) -> Vec<String> {
    let width = width.max(1);
    let chars: Vec<char> = paragraph.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let mut end = (i + width).min(chars.len());
        if end < chars.len() {
            if let Some(rel) = chars[i..end].iter().rposition(|c| *c == ' ') {
                if rel > 0 {
                    end = i + rel;
                }
            }
        }
        let chunk: String = chars[i..end].iter().collect();
        out.push(chunk.trim_end().to_string());
        i = end;
        while i < chars.len() && chars[i] == ' ' {
            i += 1;
        }
    }
    if out.is_empty() {
        out.push(String::new());
    }
    out
}

fn wrap_code(raw: &str, width: usize) -> Vec<String> {
    let width = width.max(1);
    if raw.is_empty() {
        return vec![String::new()];
    }
    let chars: Vec<char> = raw.chars().collect();
    chars
        .chunks(width)
        .map(|c| c.iter().collect::<String>())
        .collect()
}

fn truncate_str(s: &str, width: usize) -> String {
    let mut chars: Vec<char> = s.chars().collect();
    if chars.len() > width {
        chars.truncate(width.saturating_sub(1));
        chars.push('…');
    }
    chars.into_iter().collect()
}

fn truncate_pad(s: &str, width: usize) -> String {
    let mut out = truncate_str(s, width);
    while out.chars().count() < width {
        out.push(' ');
    }
    out
}

fn centered_rect(percent_x: u16, percent_y: u16, area: Rect) -> Rect {
    let popup = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Percentage((100 - percent_y) / 2),
            Constraint::Percentage(percent_y),
            Constraint::Percentage((100 - percent_y) / 2),
        ])
        .split(area);
    Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Percentage((100 - percent_x) / 2),
            Constraint::Percentage(percent_x),
            Constraint::Percentage((100 - percent_x) / 2),
        ])
        .split(popup[1])[1]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(lines: &[Line]) -> Vec<String> {
        lines.iter().map(line_text).collect()
    }

    #[test]
    fn hard_wrap_breaks_long_lines() {
        let mut lines = Vec::new();
        push_wrapped(
            &mut lines,
            "one two three four five six seven",
            Style::default(),
            10,
        );
        assert!(lines.len() > 1);
        for t in text(&lines) {
            assert!(t.chars().count() <= 10, "line too long: {t:?}");
        }
    }

    #[test]
    fn hard_wrap_preserves_newlines() {
        let mut lines = Vec::new();
        push_wrapped(&mut lines, "hello\nworld", Style::default(), 40);
        assert_eq!(lines.len(), 2);
    }

    #[test]
    fn inline_code_toggles_style() {
        let spans = inline_spans("run `cargo test` now", theme::body());
        assert!(spans.iter().any(|s| s.content.contains("cargo test")));
    }

    #[test]
    fn inline_bold_is_stripped() {
        let spans = inline_spans("a **strong** word", theme::body());
        let joined: String = spans.iter().map(|s| s.content.as_ref()).collect();
        assert_eq!(joined, "a strong word");
        assert!(spans.iter().any(|s| s.content == "strong"));
    }

    #[test]
    fn fenced_code_is_gutter_rendered() {
        let mut lines = Vec::new();
        push_markdown(&mut lines, "before\n```rust\nlet x = 1;\n```\nafter", 40);
        let joined = text(&lines).join("\n");
        assert!(joined.contains("│ let x = 1;"));
        assert!(!joined.contains("```"));
    }
}

/// Split on newlines and hard-wrap each paragraph to `width` columns (char-based).
fn push_wrapped(lines: &mut Vec<Line>, text: &str, style: Style, width: usize) {
    for paragraph in text.split('\n') {
        if paragraph.is_empty() {
            lines.push(Line::from(Span::styled(String::new(), style)));
            continue;
        }
        for chunk in wrap_paragraph(paragraph, width) {
            lines.push(Line::from(Span::styled(chunk, style)));
        }
    }
}

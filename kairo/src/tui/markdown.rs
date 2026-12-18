//! Markdown-to-Ratatui line renderer for the TUI conversation.
//!
//! Keeps output quiet and readable: wrapped prose, structured headings/lists,
//! boxed code and tables, and inline emphasis/code. All layout is width-aware
//! so wide terminals do not turn model answers into 200-column lines.

use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};

use super::theme;

pub fn render_markdown(text: &str, width: usize) -> Vec<Line<'static>> {
    let width = width.max(8);
    let raw_lines: Vec<&str> = text.split('\n').collect();
    let mut lines: Vec<Line<'static>> = Vec::new();
    let mut i = 0usize;

    while i < raw_lines.len() {
        let raw = raw_lines[i].trim_end();
        let trimmed = raw.trim_start();

        if trimmed.is_empty() {
            push_blank(&mut lines);
            i += 1;
            continue;
        }

        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            let fence = &trimmed[..3];
            let lang = trimmed.trim_start_matches(fence).trim();
            i += 1;
            let mut code_lines: Vec<&str> = Vec::new();
            while i < raw_lines.len() {
                let candidate = raw_lines[i].trim_end();
                if candidate.trim_start().starts_with(fence) {
                    i += 1;
                    break;
                }
                code_lines.push(candidate);
                i += 1;
            }
            if !lang.is_empty() {
                lines.push(Line::from(Span::styled(
                    format!("  {lang}"),
                    theme::muted_dim(),
                )));
            }
            for code in code_lines {
                push_code(&mut lines, code, width);
            }
            push_blank(&mut lines);
            continue;
        }

        if is_table_header(&raw_lines, i) {
            let header = parse_table_row(raw);
            let mut rows: Vec<Vec<String>> = Vec::new();
            i += 2;
            while i < raw_lines.len() {
                let candidate = raw_lines[i].trim_end();
                if candidate.trim().is_empty() || !candidate.contains('|') {
                    break;
                }
                rows.push(parse_table_row(candidate));
                i += 1;
            }
            push_table(&mut lines, &header, &rows, width);
            push_blank(&mut lines);
            continue;
        }

        if is_horizontal_rule(trimmed) {
            lines.push(Line::from(Span::styled("─".repeat(width), theme::rule())));
            push_blank(&mut lines);
            i += 1;
            continue;
        }

        if let Some((level, heading)) = parse_heading(trimmed) {
            let _ = level;
            push_wrapped(&mut lines, heading, theme::accent_bold(), width);
            push_blank(&mut lines);
            i += 1;
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix('>') {
            let rest = rest.strip_prefix(' ').unwrap_or(rest);
            let prefix = "  │ ";
            push_hanging(&mut lines, rest, theme::muted(), width, prefix, "    ");
            i += 1;
            continue;
        }

        if let Some((indent, marker, rest)) = parse_unordered_list(trimmed) {
            let pad = "  ".repeat(indent);
            let prefix = format!("{pad}• ");
            let hanging = format!("{pad}  ");
            let _ = marker;
            push_hanging(&mut lines, rest, theme::body(), width, &prefix, &hanging);
            i += 1;
            continue;
        }

        if let Some((indent, marker, rest)) = parse_ordered_list(trimmed) {
            let pad = "  ".repeat(indent);
            let prefix = format!("{pad}{marker} ");
            let hanging = " ".repeat(prefix.chars().count());
            push_hanging(&mut lines, rest, theme::body(), width, &prefix, &hanging);
            i += 1;
            continue;
        }

        push_inline(&mut lines, raw.trim(), theme::body(), width, "");
        i += 1;
    }

    while matches!(lines.last(), Some(line) if line.spans.iter().all(|s| s.content.is_empty())) {
        lines.pop();
    }
    lines
}

fn push_blank(lines: &mut Vec<Line<'static>>) {
    if !matches!(lines.last(), Some(line) if line.spans.iter().all(|s| s.content.is_empty())) {
        lines.push(Line::from(""));
    }
}

fn push_code(lines: &mut Vec<Line<'static>>, raw: &str, width: usize) {
    let body_w = width.saturating_sub(4).max(1);
    for chunk in wrap_code(raw, body_w) {
        lines.push(Line::from(vec![
            Span::styled("  │ ", theme::rule()),
            Span::styled(chunk, theme::code()),
        ]));
    }
}

fn parse_heading(line: &str) -> Option<(usize, &str)> {
    let hashes = line.chars().take_while(|c| *c == '#').count();
    if hashes == 0 || hashes > 6 {
        return None;
    }
    let rest = line[hashes..].strip_prefix(' ')?;
    Some((hashes, rest.trim()))
}

fn parse_unordered_list(line: &str) -> Option<(usize, char, &str)> {
    let indent_chars = line.chars().take_while(|c| *c == ' ').count();
    let rest = &line[indent_chars..];
    let marker = rest.chars().next()?;
    if !matches!(marker, '-' | '*' | '+') {
        return None;
    }
    let rest = rest[1..].strip_prefix(' ')?;
    Some((indent_chars / 2, marker, rest))
}

fn parse_ordered_list(line: &str) -> Option<(usize, String, &str)> {
    let indent_chars = line.chars().take_while(|c| *c == ' ').count();
    let rest = &line[indent_chars..];
    let digits = rest.chars().take_while(|c| c.is_ascii_digit()).count();
    if digits == 0 {
        return None;
    }
    let number = &rest[..digits];
    let after_digits = &rest[digits..];
    let sep = after_digits.chars().next()?;
    if sep != '.' && sep != ')' {
        return None;
    }
    let body = after_digits[1..].strip_prefix(' ')?;
    let marker = format!("{number}{sep}");
    Some((indent_chars / 2, marker, body))
}

fn is_horizontal_rule(line: &str) -> bool {
    let compact: String = line.chars().filter(|c| !c.is_whitespace()).collect();
    compact.len() >= 3
        && (compact.chars().all(|c| c == '-')
            || compact.chars().all(|c| c == '*')
            || compact.chars().all(|c| c == '_'))
}

fn is_table_header(lines: &[&str], index: usize) -> bool {
    if index + 1 >= lines.len() || !lines[index].contains('|') {
        return false;
    }
    let sep = lines[index + 1].trim();
    if !sep.contains('-') || !sep.contains('|') {
        return false;
    }
    let cells = parse_table_row(sep);
    !cells.is_empty()
        && cells.iter().all(|cell| {
            let c = cell.trim();
            let c = c.trim_start_matches(':').trim_end_matches(':');
            !c.is_empty() && c.chars().all(|ch| ch == '-')
        })
}

fn parse_table_row(line: &str) -> Vec<String> {
    let trimmed = line.trim().trim_matches('|');
    trimmed
        .split('|')
        .map(|cell| cell.trim().replace("<br>", " / "))
        .collect()
}

fn push_table(
    lines: &mut Vec<Line<'static>>,
    header: &[String],
    rows: &[Vec<String>],
    width: usize,
) {
    let cols = header
        .len()
        .max(rows.iter().map(Vec::len).max().unwrap_or(0));
    if cols == 0 {
        return;
    }
    let normalize = |row: &[String]| -> Vec<String> {
        (0..cols)
            .map(|i| row.get(i).cloned().unwrap_or_default())
            .collect()
    };
    let header = normalize(header);
    let rows: Vec<Vec<String>> = rows.iter().map(|row| normalize(row)).collect();

    let natural: Vec<usize> = (0..cols)
        .map(|col| {
            let h = header[col].chars().count();
            let r = rows
                .iter()
                .map(|row| row[col].chars().count())
                .max()
                .unwrap_or(0);
            h.max(r).clamp(4, 32)
        })
        .collect();
    let overhead = cols * 3 + 1;
    let available = width.saturating_sub(overhead).max(cols * 4);
    let mut widths = natural;
    while widths.iter().sum::<usize>() > available {
        if let Some((idx, _)) = widths
            .iter()
            .enumerate()
            .max_by_key(|(_, w)| **w)
            .filter(|(_, w)| **w > 4)
        {
            widths[idx] -= 1;
        } else {
            break;
        }
    }

    let border = |left: &str, mid: &str, right: &str| -> Line<'static> {
        let mut spans = vec![Span::styled(left.to_string(), theme::rule())];
        for (i, w) in widths.iter().enumerate() {
            if i > 0 {
                spans.push(Span::styled(mid.to_string(), theme::rule()));
            }
            spans.push(Span::styled("─".repeat(w + 2), theme::rule()));
        }
        spans.push(Span::styled(right.to_string(), theme::rule()));
        Line::from(spans)
    };

    lines.push(border("┌", "┬", "┐"));
    push_table_row(lines, &header, &widths, theme::accent_bold());
    lines.push(border("├", "┼", "┤"));
    for row in rows {
        push_table_row(lines, &row, &widths, theme::body());
    }
    lines.push(border("└", "┴", "┘"));
}

fn push_table_row(
    lines: &mut Vec<Line<'static>>,
    cells: &[String],
    widths: &[usize],
    style: Style,
) {
    let wrapped: Vec<Vec<String>> = cells
        .iter()
        .zip(widths.iter())
        .map(|(cell, width)| wrap_paragraph(cell, *width))
        .collect();
    let height = wrapped.iter().map(Vec::len).max().unwrap_or(1).max(1);
    for row_idx in 0..height {
        let mut spans: Vec<Span<'static>> = Vec::new();
        for (col, width) in widths.iter().enumerate() {
            if col == 0 {
                spans.push(Span::styled("│ ", theme::rule()));
            } else {
                spans.push(Span::styled(" │ ", theme::rule()));
            }
            let text = wrapped[col].get(row_idx).cloned().unwrap_or_default();
            let padded = pad_to(&text, *width);
            spans.push(Span::styled(padded, style));
        }
        spans.push(Span::styled(" │", theme::rule()));
        lines.push(Line::from(spans));
    }
}

fn pad_to(text: &str, width: usize) -> String {
    let mut out: String = text.chars().take(width).collect();
    while out.chars().count() < width {
        out.push(' ');
    }
    out
}

fn push_hanging(
    lines: &mut Vec<Line<'static>>,
    text: &str,
    base: Style,
    width: usize,
    first_prefix: &str,
    hanging_prefix: &str,
) {
    let first_w = first_prefix.chars().count();
    let hang_w = hanging_prefix.chars().count();
    let body_width = width.saturating_sub(first_w.max(hang_w)).max(1);
    let chunks = wrap_paragraph(text, body_width);
    for (i, chunk) in chunks.into_iter().enumerate() {
        let prefix = if i == 0 { first_prefix } else { hanging_prefix };
        let prefix_style = if i == 0 && first_prefix.contains('•') {
            theme::accent()
        } else {
            theme::rule()
        };
        let mut spans = vec![Span::styled(prefix.to_string(), prefix_style)];
        spans.extend(inline_spans(&chunk, base));
        lines.push(Line::from(spans));
    }
}

fn push_inline(
    lines: &mut Vec<Line<'static>>,
    text: &str,
    base: Style,
    width: usize,
    prefix: &str,
) {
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

fn push_wrapped(lines: &mut Vec<Line<'static>>, text: &str, style: Style, width: usize) {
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

pub fn inline_spans(text: &str, base: Style) -> Vec<Span<'static>> {
    let mut spans: Vec<Span<'static>> = Vec::new();
    let mut buf = String::new();
    let mut in_code = false;
    let mut bold = false;
    let mut italic = false;
    let mut strike = false;
    let mut i = 0usize;
    let chars: Vec<char> = text.chars().collect();

    while i < chars.len() {
        let ch = chars[i];
        if ch == '`' {
            flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);
            in_code = !in_code;
            i += 1;
            continue;
        }
        if ch == '*' && chars.get(i + 1) == Some(&'*') {
            flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);
            bold = !bold;
            i += 2;
            continue;
        }
        if ch == '~' && chars.get(i + 1) == Some(&'~') {
            flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);
            strike = !strike;
            i += 2;
            continue;
        }
        if ch == '*' {
            flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);
            italic = !italic;
            i += 1;
            continue;
        }
        if ch == '[' {
            // Render [label](url) as the label; URLs are kept in the label
            // when the model provides one, otherwise the label text wins.
            if let Some(close) = chars[i + 1..].iter().position(|c| *c == ']') {
                let close = i + 1 + close;
                if chars.get(close + 1) == Some(&'(') {
                    if let Some(end) = chars[close + 2..].iter().position(|c| *c == ')') {
                        let end = close + 2 + end;
                        let label: String = chars[i + 1..close].iter().collect();
                        let url: String = chars[close + 2..end].iter().collect();
                        flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);
                        let link_style = theme::accent().add_modifier(Modifier::UNDERLINED);
                        spans.push(Span::styled(
                            if label.trim().is_empty() { url } else { label },
                            link_style,
                        ));
                        i = end + 1;
                        continue;
                    }
                }
            }
        }
        buf.push(ch);
        i += 1;
    }
    flush_inline(&mut spans, &mut buf, base, in_code, bold, italic, strike);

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
    italic: bool,
    strike: bool,
) {
    if buf.is_empty() {
        return;
    }
    let mut style = if in_code { theme::inline_code() } else { base };
    if bold {
        style = style.add_modifier(Modifier::BOLD);
    }
    if italic {
        style = style.add_modifier(Modifier::ITALIC);
    }
    if strike {
        style = style.add_modifier(Modifier::CROSSED_OUT);
    }
    spans.push(Span::styled(std::mem::take(buf), style));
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
        .map(|chunk| chunk.iter().collect::<String>())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(lines: &[Line]) -> Vec<String> {
        lines
            .iter()
            .map(|line| line.spans.iter().map(|s| s.content.as_ref()).collect())
            .collect()
    }

    #[test]
    fn renders_headings_lists_and_inline_markup() {
        let lines = render_markdown(
            "## Plan\n\n- **Read** the `repo`\n- **Patch** it\n\n1. One\n2. Two",
            60,
        );
        let joined = text(&lines).join("\n");
        assert!(joined.contains("Plan"));
        assert!(joined.contains("• Read the repo"));
        assert!(joined.contains("1. One"));
        assert!(!joined.contains("**"));
        assert!(!joined.contains("`repo`"));
    }

    #[test]
    fn renders_table_without_raw_pipes() {
        let lines = render_markdown(
            "| ID | Name |\n| --- | --- |\n| W-001 | Order |\n| W-002 | Purchase |",
            60,
        );
        let joined = text(&lines).join("\n");
        assert!(joined.contains("┌"));
        assert!(joined.contains("W-001"));
        assert!(!joined.contains("| ID |"));
    }

    #[test]
    fn code_blocks_keep_gutter_and_separator() {
        let lines = render_markdown("before\n```rust\nlet x = 1;\n```\nafter", 40);
        let joined = text(&lines).join("\n");
        assert!(joined.contains("│ let x = 1;"));
        assert!(!joined.contains("```"));
    }

    #[test]
    fn long_lines_wrap_to_width() {
        let lines = render_markdown(
            "one two three four five six seven eight nine ten eleven twelve",
            16,
        );
        for line in text(&lines) {
            assert!(line.chars().count() <= 16, "line too wide: {line:?}");
        }
    }
}

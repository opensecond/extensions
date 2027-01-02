//! Shell command parser and normalizer extracting command families, fallback keys, tool names,
//! and concise human-readable job titles without leaking expanded shell values.

use serde::{Deserialize, Serialize};

/// Parsed command classification used by the duration estimator and dashboard UI.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CommandShape {
    /// Exact family key (distinguishes filters, targets, `--repeat-each`, env selectors).
    pub exact_family: String,
    /// Loosened fallback family key (groups by filter count / tool verb).
    pub fallback_family: String,
    /// Normalized primary tool name (`cargo`, `playwright`, `vitest`, `pnpm`, `dotnet`, ...).
    pub tool_name: String,
    /// Ordered step keys extracted from the command.
    pub step_keys: Vec<String>,
    /// Concise human-readable title shown in queue rows.
    pub short_title: String,
    /// `true` when the command contains shell-expanded filters (`$SPECS`) or unread steps,
    /// forcing exact-command matching until observed directly.
    pub has_unread_filters: bool,
}

const PLUMBING_CMDS: &[&str] = &[
    "echo", "printf", "mkdir", "rm", "cp", "mv", "cd", "pwd", "ls", "cat", "head", "tail", "grep",
    "rg", "awk", "sed", "tr", "wc", "sort", "uniq", "cut", "tee", "true", "false", "set", "export",
    "unset", "shift", "return", "break", "continue", "trap", "git", "sleep", "date", "which",
    "command", "test", "[",
];

/// Parses a shell command string into a deterministic [`CommandShape`].
#[must_use]
pub fn classify_command(command: &str) -> CommandShape {
    let raw_segments = split_shell_segments(command);
    let mut exact_steps = Vec::new();
    let mut fallback_steps = Vec::new();
    let mut step_keys = Vec::new();
    let mut primary_tool: Option<String> = None;
    let mut titles = Vec::new();
    let mut has_unread_filters = false;

    for seg in raw_segments {
        let tokens = tokenize_words(&seg);
        if tokens.is_empty() {
            continue;
        }
        // Skip comments and pure variable assignments.
        if tokens[0].starts_with('#') {
            continue;
        }
        let (env_prefix, rest) = strip_prefixes(&tokens);
        if rest.is_empty() {
            continue;
        }
        let cmd_word = rest[0].as_str();
        if PLUMBING_CMDS.contains(&cmd_word) {
            continue;
        }
        if cmd_word.starts_with('$') || cmd_word == "." || cmd_word == "source" {
            has_unread_filters = true;
            let raw_key = rest.join(" ");
            exact_steps.push(raw_key.clone());
            fallback_steps.push(raw_key.clone());
            step_keys.push(raw_key);
            continue;
        }

        let parsed = normalize_step(&env_prefix, rest);
        if parsed.unread {
            has_unread_filters = true;
        }
        if primary_tool.is_none() || parsed.tool == "playwright" {
            primary_tool = Some(parsed.tool.clone());
        }
        // Deduplicate non-playwright repeated steps while preserving playwright steps in order.
        if parsed.tool == "playwright" || !exact_steps.contains(&parsed.exact) {
            exact_steps.push(parsed.exact.clone());
            fallback_steps.push(parsed.fallback.clone());
            step_keys.push(parsed.exact);
            titles.push(parsed.title);
        }
    }

    if exact_steps.is_empty() {
        let collapsed = collapse_ws(command);
        let title = first_words(&collapsed, 4);
        return CommandShape {
            exact_family: format!("raw:{collapsed}"),
            fallback_family: format!("raw:{collapsed}"),
            tool_name: "shell".to_owned(),
            step_keys: vec![collapsed],
            short_title: if title.is_empty() {
                "–".to_owned()
            } else {
                title
            },
            has_unread_filters: true,
        };
    }

    let exact_family = if has_unread_filters {
        format!("raw:{}", collapse_ws(command))
    } else {
        exact_steps.join(" + ")
    };
    let fallback_family = fallback_steps.join(" + ");
    let tool_name = primary_tool.unwrap_or_else(|| "shell".to_owned());

    let short_title = if titles.len() > 1 {
        format!("{} · {} more steps", titles[0], titles.len() - 1)
    } else {
        titles.into_iter().next().unwrap_or_else(|| "–".to_owned())
    };

    CommandShape {
        exact_family,
        fallback_family,
        tool_name,
        step_keys,
        short_title,
        has_unread_filters,
    }
}

struct ParsedStep {
    tool: String,
    exact: String,
    fallback: String,
    title: String,
    unread: bool,
}

#[expect(
    clippy::too_many_lines,
    reason = "command-family normalization rules across developer tools"
)]
fn normalize_step(env_prefix: &[String], words: &[String]) -> ParsedStep {
    let prefix = if env_prefix.is_empty() {
        String::new()
    } else {
        format!("{} ", env_prefix.join(" "))
    };

    // Unwrap `npx` / `pnpm exec` / `pnpx` wrappers for tool classification.
    let (tool_words, display_prefix) = match words {
        [a, rest @ ..] if matches!(a.as_str(), "npx" | "pnpx") && !rest.is_empty() => (rest, "npx"),
        [a, b, rest @ ..]
            if a == "pnpm" && matches!(b.as_str(), "exec" | "dlx") && !rest.is_empty() =>
        {
            (rest, "pnpm")
        }
        _ => (words, ""),
    };

    // Playwright recognition
    if tool_words.len() >= 2 && tool_words[0] == "playwright" && tool_words[1] == "test" {
        return parse_playwright(&prefix, &tool_words[2..]);
    }

    // Cargo recognition (`cargo test`, `cargo clippy`, `cargo nextest run`, `cargo build`)
    if tool_words[0] == "cargo" {
        let sub = tool_words.get(1).map_or("run", String::as_str);
        let pkg = find_flag_value(tool_words, &["-p", "--package"]);
        let exact = match pkg {
            Some(p) => format!("{prefix}cargo {sub} -p {p}"),
            None => format!("{prefix}cargo {sub}"),
        };
        let fallback = format!("cargo {sub}");
        let title = match pkg {
            Some(p) => format!("cargo {sub} {p}"),
            None => format!("cargo {sub}"),
        };
        return ParsedStep {
            tool: "cargo".to_owned(),
            exact,
            fallback,
            title,
            unread: false,
        };
    }

    // Vitest / Jest
    if matches!(tool_words[0].as_str(), "vitest" | "jest") {
        let tool = tool_words[0].clone();
        let files: Vec<&str> = tool_words[1..]
            .iter()
            .filter(|w| !w.starts_with('-') && *w != "run")
            .map(String::as_str)
            .collect();
        let exact = if files.is_empty() {
            format!("{prefix}{tool}")
        } else {
            format!("{prefix}{tool} {}", files.join(" "))
        };
        let bucket = count_bucket(files.len());
        let fallback = format!("{tool} n={bucket}");
        let title = if files.is_empty() {
            format!("{tool} (suite)")
        } else if files.len() == 1 {
            format!("{tool} {}", leaf_name(files[0]))
        } else {
            format!("{tool} {} + {}", leaf_name(files[0]), files.len() - 1)
        };
        return ParsedStep {
            tool,
            exact,
            fallback,
            title,
            unread: files.iter().any(|f| f.contains('$')),
        };
    }

    // pnpm / npm run <script>
    if matches!(tool_words[0].as_str(), "pnpm" | "npm") {
        let tool = tool_words[0].clone();
        let filter = find_flag_value(tool_words, &["--filter", "-F"]);
        let script = tool_words
            .iter()
            .skip(1)
            .find(|w| !w.starts_with('-') && *w != "run" && filter != Some(w.as_str()))
            .map_or("test", String::as_str);
        let exact = match filter {
            Some(f) => format!("{prefix}{tool} --filter {f} {script}"),
            None => format!("{prefix}{tool} {script}"),
        };
        let fallback = format!("{tool} {script}");
        let title = match filter {
            Some(f) => format!("{tool} {f} {script}"),
            None => format!("{tool} {script}"),
        };
        return ParsedStep {
            tool,
            exact,
            fallback,
            title,
            unread: false,
        };
    }

    // dotnet <verb> <target>
    if tool_words[0] == "dotnet" {
        let verb = tool_words.get(1).map_or("test", String::as_str);
        let target = tool_words
            .iter()
            .skip(2)
            .find(|w| !w.starts_with('-'))
            .map_or("", String::as_str);
        let filter = find_flag_value(tool_words, &["--filter"]);
        let exact = match (target.is_empty(), filter) {
            (false, Some(f)) => format!("{prefix}dotnet {verb} {target} --filter {f}"),
            (false, None) => format!("{prefix}dotnet {verb} {target}"),
            (true, Some(f)) => format!("{prefix}dotnet {verb} --filter {f}"),
            (true, None) => format!("{prefix}dotnet {verb}"),
        };
        let fallback = format!("dotnet {verb}");
        let title = if target.is_empty() {
            format!("dotnet {verb}")
        } else {
            format!("dotnet {verb} {}", leaf_name(target))
        };
        return ParsedStep {
            tool: "dotnet".to_owned(),
            exact,
            fallback,
            title,
            unread: false,
        };
    }

    // xcodebuild / gradle / pytest
    if matches!(
        tool_words[0].as_str(),
        "xcodebuild" | "pytest" | "gradle" | "./gradlew"
    ) {
        let tool = leaf_name(&tool_words[0]).to_owned();
        let exact = format!("{prefix}{}", first_n_words(tool_words, 3));
        let fallback = tool.clone();
        let title = first_n_words(tool_words, 2);
        return ParsedStep {
            tool,
            exact,
            fallback,
            title,
            unread: false,
        };
    }

    // Script by path (e.g. `./scripts/gate.sh ...`)
    let script_ext = std::path::Path::new(&tool_words[0])
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("sh") || e.eq_ignore_ascii_case("mjs"));
    if tool_words[0].contains('/') || script_ext {
        let script = tool_words[0].clone();
        let title = if tool_words.len() > 1 && !tool_words[1].starts_with('-') {
            format!("{} {}", leaf_name(&script), tool_words[1])
        } else {
            leaf_name(&script).to_owned()
        };
        return ParsedStep {
            tool: "script".to_owned(),
            exact: format!("{prefix}{script}"),
            fallback: script,
            title,
            unread: false,
        };
    }

    let tool = if display_prefix.is_empty() {
        tool_words[0].clone()
    } else {
        format!("{display_prefix} {}", tool_words[0])
    };
    let head3 = first_n_words(tool_words, 3);
    ParsedStep {
        tool: tool_words[0].clone(),
        exact: format!("{prefix}{head3}"),
        fallback: tool,
        title: first_n_words(tool_words, 2),
        unread: false,
    }
}

fn parse_playwright(prefix: &str, args: &[String]) -> ParsedStep {
    let mut filters = Vec::new();
    let mut grep: Option<String> = None;
    let mut repeat_each: u32 = 1;
    let mut workers: Option<String> = None;
    let mut unread = false;

    let mut i = 0;
    while i < args.len() {
        let arg = args[i].as_str();
        if arg == "-g" || arg == "--grep" {
            if let Some(val) = args.get(i + 1) {
                if val.contains('$') {
                    unread = true;
                }
                grep = Some(val.clone());
                i += 2;
                continue;
            }
        } else if let Some(val) = arg.strip_prefix("--grep=") {
            if val.contains('$') {
                unread = true;
            }
            grep = Some(val.to_owned());
            i += 1;
            continue;
        } else if arg == "--repeat-each" {
            if let Some(val) = args.get(i + 1) {
                repeat_each = val.parse::<u32>().unwrap_or(1);
                i += 2;
                continue;
            }
        } else if let Some(val) = arg.strip_prefix("--repeat-each=") {
            repeat_each = val.parse::<u32>().unwrap_or(1);
            i += 1;
            continue;
        } else if arg == "--workers" || arg == "-j" {
            if let Some(val) = args.get(i + 1) {
                workers = Some(val.clone());
                i += 2;
                continue;
            }
        } else if let Some(val) = arg.strip_prefix("--workers=") {
            workers = Some(val.to_owned());
            i += 1;
            continue;
        } else if !arg.starts_with('-') {
            if arg.contains('$') {
                unread = true;
            }
            filters.push(arg.to_owned());
        }
        i += 1;
    }

    let rep_tag = match repeat_each {
        0 | 1 => String::new(),
        2..=5 => " r=2-5".to_owned(),
        _ => " r=6+".to_owned(),
    };
    let w_tag = workers
        .as_deref()
        .map_or_else(String::new, |w| format!(" w={w}"));
    let g_tag = grep
        .as_deref()
        .map_or_else(String::new, |g| format!(" -g {g}"));

    let exact = if filters.is_empty() {
        format!("{prefix}playwright test{g_tag}{rep_tag}{w_tag}")
    } else {
        format!(
            "{prefix}playwright test {}{g_tag}{rep_tag}{w_tag}",
            filters.join(" ")
        )
    };
    let fallback_g = if grep.is_some() { " filtered" } else { "" };
    let fallback = format!(
        "playwright n={}{fallback_g}{rep_tag}",
        count_bucket(filters.len())
    );

    let mut title = if filters.is_empty() {
        "playwright test".to_owned()
    } else if filters.len() == 1 {
        format!("playwright {}", leaf_name(&filters[0]))
    } else {
        format!(
            "playwright {} + {}",
            leaf_name(&filters[0]),
            filters.len() - 1
        )
    };
    if repeat_each > 1 {
        use std::fmt::Write as _;
        write!(title, " ×{repeat_each}").ok();
    }

    ParsedStep {
        tool: "playwright".to_owned(),
        exact,
        fallback,
        title,
        unread,
    }
}

fn count_bucket(n: usize) -> &'static str {
    match n {
        0 => "0",
        1 => "1",
        2..=5 => "2-5",
        _ => "6+",
    }
}

fn leaf_name(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

fn first_n_words(words: &[String], n: usize) -> String {
    words.iter().take(n).cloned().collect::<Vec<_>>().join(" ")
}

fn first_words(text: &str, n: usize) -> String {
    text.split_whitespace()
        .take(n)
        .collect::<Vec<_>>()
        .join(" ")
}

fn collapse_ws(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn find_flag_value<'a>(words: &'a [String], flags: &[&str]) -> Option<&'a str> {
    for (idx, word) in words.iter().enumerate() {
        for flag in flags {
            if word == flag {
                return words.get(idx + 1).map(String::as_str);
            }
            if let Some(rest) = word.strip_prefix(&format!("{flag}=")) {
                return Some(rest);
            }
        }
    }
    None
}

fn strip_prefixes(tokens: &[String]) -> (Vec<String>, &[String]) {
    let mut env = Vec::new();
    let mut i = 0;
    while i < tokens.len() {
        let tok = tokens[i].as_str();
        if tok == "env" {
            i += 1;
            continue;
        }
        if tok == "timeout" {
            i += 2;
            continue;
        }
        if let Some((k, v)) = tok.split_once('=')
            && !k.is_empty()
            && k.bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
        {
            if k.ends_with("WORKERS") {
                env.push(format!("w={v}"));
            } else if v.contains('$') {
                env.push(format!("{k}=$"));
            } else if v.len() <= 24 {
                env.push(format!("{k}={v}"));
            }
            i += 1;
            continue;
        }
        break;
    }
    env.sort();
    (env, &tokens[i.min(tokens.len())..])
}

/// Splits a shell script on `;`, `&&`, `||`, `|`, and newlines outside quotes.
fn split_shell_segments(input: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut escaped = false;
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        if escaped {
            cur.push(ch);
            escaped = false;
            i += 1;
            continue;
        }
        if ch == '\\' && !in_single {
            cur.push(ch);
            escaped = true;
            i += 1;
            continue;
        }
        if ch == '\'' && !in_double {
            in_single = !in_single;
            cur.push(ch);
            i += 1;
            continue;
        }
        if ch == '"' && !in_single {
            in_double = !in_double;
            cur.push(ch);
            i += 1;
            continue;
        }
        if !in_single && !in_double {
            if ch == '\n' || ch == ';' {
                if !cur.trim().is_empty() {
                    out.push(std::mem::take(&mut cur));
                }
                i += 1;
                continue;
            }
            if (ch == '&' && chars.get(i + 1) == Some(&'&'))
                || (ch == '|' && chars.get(i + 1) == Some(&'|'))
            {
                if !cur.trim().is_empty() {
                    out.push(std::mem::take(&mut cur));
                }
                i += 2;
                continue;
            }
            if ch == '|' {
                if !cur.trim().is_empty() {
                    out.push(std::mem::take(&mut cur));
                }
                i += 1;
                continue;
            }
        }
        cur.push(ch);
        i += 1;
    }
    if !cur.trim().is_empty() {
        out.push(cur);
    }
    out
}

/// Tokenizes one command segment into words, stripping simple shell redirects (`2>&1`, `>file`).
fn tokenize_words(seg: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut cur = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut escaped = false;

    for ch in seg.chars() {
        if escaped {
            cur.push(ch);
            escaped = false;
            continue;
        }
        if ch == '\\' && !in_single {
            escaped = true;
            continue;
        }
        if ch == '\'' && !in_double {
            in_single = !in_single;
            continue;
        }
        if ch == '"' && !in_single {
            in_double = !in_double;
            continue;
        }
        if !in_single && !in_double && ch.is_whitespace() {
            if !cur.is_empty() {
                words.push(std::mem::take(&mut cur));
            }
            continue;
        }
        cur.push(ch);
    }
    if !cur.is_empty() {
        words.push(cur);
    }

    // Drop redirection tokens (`2>&1`, `>/dev/null`, `>` followed by target).
    let mut clean = Vec::with_capacity(words.len());
    let mut skip_next = false;
    for w in words {
        if skip_next {
            skip_next = false;
            continue;
        }
        if matches!(w.as_str(), ">" | ">>" | "2>" | "1>" | "<") {
            skip_next = true;
            continue;
        }
        if w.starts_with('>') || w.starts_with("2>") || w.starts_with("1>") {
            continue;
        }
        clean.push(w);
    }
    clean
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_playwright_cargo_and_strips_plumbing() {
        let shape = classify_command(
            "echo starting && npx playwright test tests/e2e/login.spec.ts --repeat-each 3 --workers 2",
        );
        assert_eq!(shape.tool_name, "playwright");
        assert!(shape.exact_family.contains("tests/e2e/login.spec.ts"));
        assert!(shape.exact_family.contains("r=2-5"));
        assert_eq!(shape.fallback_family, "playwright n=1 r=2-5");
        assert_eq!(shape.short_title, "playwright login.spec.ts ×3");
        assert!(!shape.has_unread_filters);

        let cargo =
            classify_command("cargo clippy -p opensecond-server && cargo test -p opensecond-core");
        assert_eq!(cargo.tool_name, "cargo");
        assert_eq!(
            cargo.exact_family,
            "cargo clippy -p opensecond-server + cargo test -p opensecond-core"
        );
        assert_eq!(
            cargo.short_title,
            "cargo clippy opensecond-server · 1 more steps"
        );
    }

    #[test]
    fn shell_expanded_playwright_filter_marks_unread() {
        let shape = classify_command("npx playwright test $SPECS");
        assert!(shape.has_unread_filters);
        assert!(shape.exact_family.starts_with("raw:"));
    }

    #[test]
    fn classifies_vitest_pytest_xcodebuild_gradle_dotnet_and_scripts() {
        let v = classify_command("npx vitest run src/foo.test.ts");
        assert_eq!(v.tool_name, "vitest");
        assert!(v.short_title.contains("vitest"));

        let py = classify_command("pytest tests/unit/test_auth.py -k login");
        assert_eq!(py.tool_name, "pytest");

        let xc = classify_command("xcodebuild test -scheme App");
        assert_eq!(xc.tool_name, "xcodebuild");

        let gr = classify_command("./gradlew assembleRelease");
        assert_eq!(gr.tool_name, "gradlew");

        let dn = classify_command("dotnet test MyApp.Tests.csproj");
        assert_eq!(dn.tool_name, "dotnet");

        let sh = classify_command("./scripts/release-gate.sh check");
        assert_eq!(sh.tool_name, "script");
        assert_eq!(sh.short_title, "release-gate.sh check");
    }

    #[test]
    fn strips_env_prefixes_timeout_and_redirections() {
        let shape = classify_command("CI=1 timeout 300 cargo test -p core 2>&1 >/tmp/out.log");
        assert_eq!(shape.tool_name, "cargo");
        assert!(!shape.exact_family.contains("2>&1"));
        assert!(!shape.exact_family.contains("/tmp/out.log"));
    }

    #[test]
    fn splits_chained_commands_respecting_quotes() {
        let shape = classify_command("echo \"a && b\" && cargo clippy && pnpm --filter web test");
        assert_eq!(shape.step_keys.len(), 2);
        assert!(shape.exact_family.contains("cargo clippy"));
        assert!(shape.exact_family.contains("pnpm"));
    }

    #[test]
    fn handles_playwright_grep_and_multiple_specs() {
        let shape =
            classify_command("pnpm exec playwright test a.spec.ts b.spec.ts -g \"checkout flow\"");
        assert_eq!(shape.tool_name, "playwright");
        assert!(shape.short_title.contains("a.spec.ts + 1"));
    }

    #[test]
    fn fallback_handles_empty_or_plumbing_only_command() {
        let shape = classify_command("echo hello && mkdir -p tmp");
        assert_ne!(shape.exact_family, "");
        assert_ne!(shape.short_title, "");
    }
}

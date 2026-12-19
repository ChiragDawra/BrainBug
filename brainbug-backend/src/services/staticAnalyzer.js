/**
 * Rule-based code checker. It runs before the AI model on every analysis:
 * its findings go into the Gemini prompt as hard evidence, and when Gemini
 * is not configured or fails, they become the analysis on their own, so the
 * app still works with no API key.
 *
 * Rules are deliberately conservative pattern checks. Each one names a bug
 * category, the line it fired on, why it is a problem, and how to fix it.
 */

const EXT_LANG = {
  py: "Python",
  js: "JavaScript",
  jsx: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  java: "Java",
};

export const LANGUAGES = ["TypeScript", "JavaScript", "Python", "Java", "Other"];

export function languageFromPath(filePath = "") {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? "Other";
}

/** Best guess at the language when there is no file name to go on. */
export function guessLanguage(code) {
  if (/^\s*(public\s+)?(class|interface)\s+\w+[\s\S]*\b(public|private|protected)\s+(static\s+)?\w+[\w<>[\]]*\s+\w+\s*\(/m.test(code)) return "Java";
  if (/^\s*def\s+\w+\s*\(.*\)\s*(->\s*[\w[\], ]+)?:\s*$/m.test(code) || /^\s*(import|from)\s+\w+.*$/m.test(code) && /:\s*$/m.test(code)) return "Python";
  if (/:\s*(string|number|boolean|any|unknown|void)\b|\binterface\s+\w+\s*\{|\btype\s+\w+\s*=/.test(code)) return "TypeScript";
  if (/\b(const|let|var|function)\b|=>/.test(code)) return "JavaScript";
  return "Other";
}

const SEVERITY_WEIGHT = { high: 3, medium: 2, low: 1 };

/**
 * Each rule: languages it applies to ("*" for all), a per-line test (or a
 * whole-file `check`), and the text shown to the developer.
 */
const RULES = [
  {
    id: "py-div-len",
    langs: ["Python"],
    bugType: "Division by Zero",
    severity: "high",
    test: (line) => /\/\s*len\s*\(/.test(line),
    message: "Divides by len(...) with no check for an empty collection, which raises ZeroDivisionError.",
    fix: "Return early or raise a clear error when the collection is empty before dividing.",
  },
  {
    id: "py-mutable-default",
    langs: ["Python"],
    bugType: "Mutable Default Argument",
    severity: "high",
    test: (line) => /^\s*def\s+\w+\s*\([^)]*=\s*(\[\s*\]|\{\s*\}|set\(\s*\)|list\(\s*\)|dict\(\s*\))/.test(line),
    message: "A mutable default argument is shared by every call, so changes leak between calls.",
    fix: "Default to None and create the list or dict inside the function.",
  },
  {
    id: "py-bare-except",
    langs: ["Python"],
    bugType: "Error Handling",
    severity: "medium",
    test: (line) => /^\s*except\s*:/.test(line),
    message: "A bare except catches everything, including KeyboardInterrupt and real bugs.",
    fix: "Catch the specific exceptions you expect, for example except ValueError:.",
  },
  {
    id: "py-none-equality",
    langs: ["Python"],
    bugType: "Comparison Error",
    severity: "low",
    test: (line) => /[!=]=\s*None\b/.test(line),
    message: "Compares with None using == or !=, which can be overridden by __eq__.",
    fix: "Use `is None` or `is not None`.",
  },
  {
    id: "py-is-literal",
    langs: ["Python"],
    bugType: "Logic Error",
    severity: "medium",
    test: (line) => /\bis\s+(not\s+)?(-?\d+|"[^"]*"|'[^']*')/.test(line),
    message: "Uses `is` to compare with a literal; `is` checks identity, not equality.",
    fix: "Use == to compare values.",
  },
  {
    id: "py-open-no-with",
    langs: ["Python"],
    bugType: "Resource Leak",
    severity: "low",
    test: (line) => /=\s*open\s*\(/.test(line) && !/^\s*with\b/.test(line),
    message: "Opens a file without a with-block, so it may never be closed if an error occurs.",
    fix: "Use `with open(...) as f:`.",
  },
  {
    id: "js-loose-equality",
    langs: ["JavaScript", "TypeScript"],
    bugType: "Type Coercion",
    severity: "medium",
    test: (line) => {
      const code = stripStrings(line);
      return /[^=!<>]==[^=]|!=[^=]/.test(code) && !/[=!]=\s*null\b/.test(code);
    },
    message: "Uses == or != which coerce types, so 0 == '' and '1' == 1 are true.",
    fix: "Use === and !== for comparisons.",
  },
  {
    id: "js-var",
    langs: ["JavaScript", "TypeScript"],
    bugType: "Scope Issue",
    severity: "low",
    test: (line) => /^\s*var\s+\w+/.test(line),
    message: "var is function-scoped and hoisted, a common source of closure and loop bugs.",
    fix: "Use const, or let if the value is reassigned.",
  },
  {
    id: "off-by-one-length",
    langs: ["JavaScript", "TypeScript", "Java"],
    bugType: "Off-by-One Error",
    severity: "high",
    test: (line) => /\bfor\s*\(.*<=\s*[\w.]+\.(length|size\(\))/.test(line),
    message: "The loop runs while index <= length, so the last pass reads one past the end.",
    fix: "Loop while index < length.",
  },
  {
    id: "assign-in-condition",
    langs: ["JavaScript", "TypeScript", "Java"],
    bugType: "Logic Error",
    severity: "high",
    test: (line) => /\b(if|while)\s*\(\s*[\w.[\]]+\s*=[^=]/.test(stripStrings(line)),
    message: "Assigns inside a condition where a comparison was almost certainly meant.",
    fix: "Use === (or == in Java) to compare.",
  },
  {
    id: "async-foreach",
    langs: ["JavaScript", "TypeScript"],
    bugType: "Async Error",
    severity: "high",
    test: (line) => /\.forEach\s*\(\s*async\b/.test(line),
    message: "forEach does not wait for async callbacks, so the code after it runs before they finish.",
    fix: "Use for...of with await, or await Promise.all(items.map(...)).",
  },
  {
    id: "empty-catch",
    langs: ["JavaScript", "TypeScript", "Java"],
    bugType: "Error Handling",
    severity: "medium",
    test: (line) => /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(line),
    message: "An empty catch block hides errors and makes failures silent.",
    fix: "Log the error or handle it; rethrow if you cannot recover.",
  },
  {
    id: "java-string-equality",
    langs: ["Java"],
    bugType: "String Comparison",
    severity: "high",
    test: (line) => /(\w+\s*[!=]=\s*"|"\s*[!=]=\s*\w+)/.test(line),
    message: "Compares strings with == or !=, which checks references, not contents.",
    fix: 'Use .equals(), for example "yes".equals(answer).',
  },
  {
    id: "infinite-loop",
    langs: ["*"],
    bugType: "Infinite Loop",
    severity: "high",
    check: (code) => {
      const hits = [];
      const lines = code.split("\n");
      lines.forEach((line, i) => {
        if (!/^\s*while\s*(\(\s*true\s*\)|True\s*:|1\s*:)/.test(line)) return;
        // Look at the loop body for a way out.
        const indent = line.match(/^\s*/)[0].length;
        let exits = false;
        for (let j = i + 1; j < lines.length; j++) {
          const l = lines[j];
          if (l.trim() && l.match(/^\s*/)[0].length <= indent && !/^\s*[})]/.test(l)) break;
          if (/\b(break|return|throw|raise|sys\.exit|process\.exit)\b/.test(l)) {
            exits = true;
            break;
          }
        }
        if (!exits) hits.push(i + 1);
      });
      return hits;
    },
    message: "An unconditional loop with no break, return or throw in its body never ends.",
    fix: "Add an exit condition or a break when the work is done.",
  },
  {
    id: "hardcoded-secret",
    langs: ["*"],
    bugType: "Hardcoded Secret",
    severity: "high",
    test: (line) => /\b(password|passwd|secret|api_?key|token)\s*[:=]\s*["'][^"']{6,}["']/i.test(line),
    message: "A password or key is written in the code, so anyone with the code has it.",
    fix: "Load it from an environment variable or a secrets manager.",
  },
];

/** Remove string literal contents so operators inside strings do not trigger rules. */
function stripStrings(line) {
  return line.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, '""');
}

function isComment(line, language) {
  const t = line.trim();
  if (language === "Python") return t.startsWith("#");
  return t.startsWith("//") || t.startsWith("*") || t.startsWith("/*");
}

/**
 * Run every rule that applies to the language.
 * @returns {{ language: string, findings: Array, bug_count: number, quality_score: number, bugs: string[] }}
 */
export function analyzeStatic(code, language) {
  const lang = LANGUAGES.includes(language) && language !== "Other" ? language : guessLanguage(code);
  const lines = code.split("\n");
  const findings = [];
  for (const rule of RULES) {
    if (!rule.langs.includes("*") && !rule.langs.includes(lang)) continue;
    const hitLines = rule.check
      ? rule.check(code)
      : lines.flatMap((line, i) => (!isComment(line, lang) && rule.test(line) ? [i + 1] : []));
    for (const line of hitLines) {
      findings.push({
        rule: rule.id,
        bugType: rule.bugType,
        severity: rule.severity,
        line,
        snippet: lines[line - 1]?.trim().slice(0, 160) ?? "",
        message: rule.message,
        fix: rule.fix,
      });
    }
  }
  findings.sort((a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity] || a.line - b.line);
  const penalty = findings.reduce((n, f) => n + SEVERITY_WEIGHT[f.severity], 0);
  return {
    language: lang,
    findings,
    bug_count: findings.length,
    bugs: [...new Set(findings.map((f) => f.bugType))],
    quality_score: Math.max(0, Math.round((10 - penalty * 0.8) * 10) / 10),
  };
}

/**
 * Turn the checker's output into the same shape Gemini returns, for when the
 * AI is unavailable. The most severe finding leads.
 */
export function analysisFromFindings(staticResult) {
  const [top, ...rest] = staticResult.findings;
  if (!top) {
    return {
      hasBug: false,
      bugType: "No Issues Found",
      rootCause: "None of the built-in checks found a problem in this code.",
      recommendation: "The checks cover common mistakes only. Add an AI key for a deeper review.",
      suggestedFix: "No change needed.",
    };
  }
  const others = rest.length ? ` ${rest.length} more issue${rest.length === 1 ? "" : "s"} found: ${[...new Set(rest.map((f) => f.bugType))].join(", ")}.` : "";
  return {
    hasBug: true,
    bugType: top.bugType,
    rootCause: `Line ${top.line}: ${top.message}${others}`,
    recommendation: top.fix,
    suggestedFix: `${top.fix} (line ${top.line}: \`${top.snippet}\`)`,
  };
}

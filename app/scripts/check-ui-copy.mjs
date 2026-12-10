import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ALLOWED_ATTRS = new Set([
  'title',
  'placeholder',
  'aria-label',
  'aria-description',
  'alt',
  'label',
  'description',
  'emptyText',
  'pendingLabel',
  'successLabel',
  'errorLabel',
]);

const ZH_JARGON_TERMS = [
  '离线确定性',
  '对比蒸馏卡',
  '下游结果',
  '请求审计',
  '评估留出',
  '壳层',
];

const INTERNAL_FILE_TERMS = [
  'server.json',
  'mysekai-state.json',
  'suite-latest.bin',
  'config.json',
  'manifest.json',
];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const RULES = [
  ['backtick', /`/g],
  ['zh_jargon', new RegExp(ZH_JARGON_TERMS.map(escapeRegex).join('|'), 'g')],
  ['en_jargon', /(?<![A-Za-z0-9_-])(?:OTA|PAC|MD3|SHA-256|SHA256|UUID)(?![A-Za-z0-9_-])/g],
  ['internal_file', new RegExp(INTERNAL_FILE_TERMS.map(escapeRegex).join('|'), 'g')],
  [
    'backend_enum',
    /(?<![A-Za-z0-9_-])(?:userMysekaiFixtures|userMysekaiBlueprints|userMysekaiCharacterTalks|assets_http|web_auth|wall_appearance|spawned|harvested|destroyed|unauthorized|start_live)(?![A-Za-z0-9_-])/g,
  ],
];

function extractTexts(expr, preserveDynamicHole = false) {
  if (!expr) return preserveDynamicHole ? [' '] : [];
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [expr.text];
  }
  if (ts.isTemplateExpression(expr)) {
    const parts = [expr.head.text];
    for (const span of expr.templateSpans) {
      parts.push(' ', span.literal.text);
    }
    return [parts.join('')];
  }
  if (ts.isParenthesizedExpression(expr)) {
    return extractTexts(expr.expression, preserveDynamicHole);
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...extractTexts(expr.whenTrue, false),
      ...extractTexts(expr.whenFalse, false),
    ];
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const leftOpts = extractTexts(expr.left, true);
    const rightOpts = extractTexts(expr.right, true);
    const combined = [];
    for (const l of leftOpts.slice(0, 8)) {
      for (const r of rightOpts.slice(0, 8)) {
        combined.push(l + r);
      }
    }
    return combined;
  }
  return preserveDynamicHole ? [' '] : [];
}

function isNoticeCall(node) {
  if (ts.isIdentifier(node.expression)) {
    const name = node.expression.text;
    return name === 'alert' || name === 'confirm' || /^set.*(?:Notice|Message|Tip|Hint)$/.test(name);
  }
  if (ts.isPropertyAccessExpression(node.expression)) {
    const name = node.expression.name.text;
    if ((name === 'alert' || name === 'confirm') && ts.isIdentifier(node.expression.expression)) {
      return node.expression.expression.text === 'window';
    }
    return /^set.*(?:Notice|Message|Tip|Hint)$/.test(name);
  }
  return false;
}

function scriptKindFor(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (lower.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (lower.endsWith('.ts')) return ts.ScriptKind.TS;
  return ts.ScriptKind.TSX;
}

function lineHasAllowComment(lines, startLine, endLine) {
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine);
  for (let i = from; i <= to; i += 1) {
    const lineText = lines[i - 1];
    if (lineText.includes('// ui-copy: ok') || lineText.includes('{/* ui-copy: ok */}')) {
      return true;
    }
  }
  return false;
}

export function scanSource(source, filename = '<memory>.tsx') {
  const sf = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, scriptKindFor(filename));
  const lines = source.split(/\r?\n/);
  const violations = [];
  const seen = new Set();

  function record(node, candidates) {
    if (!candidates.length) return;
    const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
    if (lineHasAllowComment(lines, startLine, endLine)) return;

    for (const raw of candidates) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const collapsed = trimmed.replace(/\s+/g, ' ');
      const excerpt = collapsed.length > 80 ? `${collapsed.slice(0, 77)}...` : collapsed;

      for (const [rule, pattern] of RULES) {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(raw)) !== null) {
          const token = match[0];
          const key = `${startLine}|${rule}|${token}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({
            file: filename,
            line: startLine,
            rule,
            token,
            excerpt,
          });
        }
      }
    }
  }

  function visit(node) {
    if (ts.isJsxText(node)) {
      record(node, [node.text]);
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      node.parent &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      record(node, extractTexts(node.expression));
    } else if (ts.isJsxAttribute(node) && ALLOWED_ATTRS.has(node.name.text) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) {
        record(node.initializer, [node.initializer.text]);
      } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
        record(node.initializer, extractTexts(node.initializer.expression));
      }
    } else if (ts.isCallExpression(node) && isNoticeCall(node) && node.arguments.length > 0) {
      record(node.arguments[0], extractTexts(node.arguments[0]));
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  violations.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule) || a.token.localeCompare(b.token));
  return violations;
}

export function scanFiles(filePaths) {
  const all = [];
  for (const filePath of filePaths) {
    const source = fs.readFileSync(filePath, 'utf8');
    all.push(...scanSource(source, filePath));
  }
  return all;
}

export function collectTargetFiles(dir) {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTargetFiles(full));
    } else if (entry.isFile()) {
      if (
        (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) &&
        !entry.name.endsWith('.test.ts') &&
        !entry.name.endsWith('.test.tsx') &&
        !entry.name.endsWith('.d.ts')
      ) {
        out.push(full);
      }
    }
  }
  return out;
}

export function scanDirectory(dir) {
  return scanFiles(collectTargetFiles(dir));
}

function main(argv = process.argv.slice(2)) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const defaultDir = path.resolve(__dirname, '..', 'src');
  const files = argv.length ? argv.map((p) => path.resolve(p)) : collectTargetFiles(defaultDir);
  const violations = scanFiles(files);
  if (!violations.length) {
    console.log(`UI copy guard passed: 0 violations (${files.length} files scanned)`);
    return 0;
  }
  for (const v of violations) {
    console.log(`${v.file}:${v.line} [${v.rule}] ${v.token} — ${v.excerpt}`);
  }
  console.log(`UI copy guard failed: ${violations.length} violation(s)`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}

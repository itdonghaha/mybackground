import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const KB_DIR = path.join(ROOT, 'knowledge');
const OUT_FILE = path.join(KB_DIR, 'knowledge.js');

function walkMarkdown(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkMarkdown(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files;
}

function stripWrappingQuotes(value) {
  const v = value.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1).trim();
  }
  return v;
}

function parseTags(raw) {
  if (!raw) return [];
  let inner = raw.trim();
  if (inner.startsWith('[') && inner.endsWith(']')) {
    inner = inner.slice(1, -1);
  }
  return inner
    .split(/[,，]/)
    .map((item) => stripWrappingQuotes(item))
    .filter(Boolean);
}

function parseFrontmatter(rawText) {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized.trim() };
  }

  const meta = {};
  const lines = match[1].split('\n');
  let currentKey = null;

  for (const line of lines) {
    const listItem = line.match(/^\s*-\s+(.*)$/);
    if (listItem && currentKey === 'tags') {
      meta.tags = meta.tags || [];
      const val = stripWrappingQuotes(listItem[1]);
      if (val) meta.tags.push(val);
      continue;
    }

    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      currentKey = null;
      continue;
    }

    const key = kv[1].trim();
    const val = kv[2].trim();
    currentKey = key;

    if (key === 'tags') {
      if (val) meta.tags = parseTags(val);
      else meta.tags = meta.tags || [];
    } else {
      meta[key] = stripWrappingQuotes(val);
    }
  }

  return { meta, body: match[2].trim() };
}

function extractTitleAndBody(metaTitle, body, fileName) {
  if (metaTitle) {
    return { title: metaTitle, content: body };
  }
  const lines = body.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      const remaining = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n').trim();
      return { title: h1[1].trim(), content: remaining };
    }
    break;
  }
  return {
    title: fileName.replace(/\.md$/i, ''),
    content: body
  };
}

function stripMarkdown(md) {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_~>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSummary(metaSummary, content) {
  if (metaSummary) return metaSummary;
  const withoutCode = content.replace(/```[\s\S]*?```/g, '');
  const paragraphs = withoutCode.split(/\n{2,}/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('|') || trimmed.startsWith('---')) {
      continue;
    }
    const plain = stripMarkdown(trimmed);
    if (plain) {
      return plain.length > 96 ? `${plain.slice(0, 96).trim()}…` : plain;
    }
  }
  const fallback = stripMarkdown(withoutCode);
  return fallback.length > 96 ? `${fallback.slice(0, 96).trim()}…` : fallback;
}

function formatDate(rawDate, stat) {
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return rawDate;
  }
  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return stat.mtime.toISOString().slice(0, 10);
}

function buildKnowledge() {
  if (!fs.existsSync(KB_DIR)) {
    fs.mkdirSync(KB_DIR, { recursive: true });
  }

  const mdFiles = walkMarkdown(KB_DIR);
  const docs = mdFiles.map((filePath) => {
    const raw = fs.readFileSync(filePath, 'utf8');
    const stat = fs.statSync(filePath);
    const relFromKb = path.relative(KB_DIR, filePath).split(path.sep).join('/');
    const sourcePath = `knowledge/${relFromKb}`;
    const segments = relFromKb.split('/');
    const folderCategory = segments.length > 1 ? segments[0] : '未分类';

    const { meta, body } = parseFrontmatter(raw);
    const { title, content } = extractTitleAndBody(meta.title, body, path.basename(filePath));
    const category = meta.category || folderCategory;
    const date = formatDate(meta.date, stat);
    const tags = Array.isArray(meta.tags) && meta.tags.length ? meta.tags : [category];
    const summary = extractSummary(meta.summary, content);
    const charCount = content.replace(/\s+/g, '').length;
    const readTime = `${Math.max(1, Math.ceil(charCount / 280))} 分钟`;
    const id = relFromKb
      .replace(/\.md$/i, '')
      .replace(/\//g, '--')
      .replace(/\s+/g, '-');

    return {
      id,
      title,
      date,
      category,
      tags,
      readTime,
      summary,
      sourcePath,
      content
    };
  });

  docs.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.sourcePath.localeCompare(b.sourcePath);
  });

  const output = `// Auto-generated by scripts/build-knowledge.mjs — do not edit manually.\nwindow.DONG_KNOWLEDGE = ${JSON.stringify(docs, null, 2)};\n`;
  fs.writeFileSync(OUT_FILE, output, 'utf8');
  console.log(`Built ${docs.length} knowledge note(s) -> ${path.relative(ROOT, OUT_FILE)}`);
}

buildKnowledge();

const POS_TOKEN =
  "(?:n|v|adj|adv|prep|conj|pron|phr\\s*v|phrasal\\s*verb|idiom|n\\/v|v\\/n|adj\\/adv|noun|verb|adjective|adverb)";
const POS_SPLIT_RE = new RegExp(
  `^(.+?)\\s*\\(\\s*(${POS_TOKEN})\\s*\\.?\\s*\\)\\s*(?:[:：\\-–—]\\s*)?(.+)$`,
  "i",
);
const LEADING_INDEX_RE = /^\s*(?:[•●▪\-*]+|\d{1,3}[.):-]?)\s+/;

function normalizePos(raw) {
  const clean = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[().]/g, "")
    .replace(/\s+/g, " ");
  const map = {
    noun: "n",
    verb: "v",
    adjective: "adj",
    adverb: "adv",
    preposition: "prep",
    conjunction: "conj",
    pronoun: "pron",
    "phrasal verb": "phr v",
    phrv: "phr v",
  };
  return map[clean] || clean;
}

function buildEntry(englishChain, viRaw, posRaw = "", aliasesRaw = "") {
  const parts = englishChain.split(/[=＝]/).map((v) => v.trim());
  const [en, ...chain] = parts;
  const vi = String(viRaw || "").trim();
  const pos = normalizePos(posRaw);
  if (!en || !vi || chain.some((term) => !term)) return null;
  const seen = new Set([en.toLowerCase()]);
  const synonyms = [
    ...chain,
    ...String(aliasesRaw || "").split(/[,，=＝;/]/),
  ]
    .map((term) => term.trim())
    .filter((term) => {
      const key = term.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");
  if (
    en.length > 180 ||
    vi.length > 400 ||
    pos.length > 30 ||
    synonyms.length > 1500
  )
    return null;
  return { en, vi, pos, synonyms, clue: "" };
}

export function parsePastedEntry(line) {
  const cleaned = String(line || "").replace(LEADING_INDEX_RE, "").trim();
  if (!cleaned) return null;

  // 1. Tab-separated columns: en[\t]vi[\t]pos[\t]synonyms
  if (cleaned.includes("\t")) {
    const columns = cleaned.split("\t").map((v) => v.trim());
    if (columns.length >= 2 && columns.length <= 4) {
      const [english, vi, pos = "", aliases = ""] = columns;
      const inlinePos = english.match(
        new RegExp(`^(.+?)\\s*\\(\\s*(${POS_TOKEN})\\s*\\.?\\s*\\)$`, "i"),
      );
      if (inlinePos) {
        return buildEntry(inlinePos[1], vi, pos || inlinePos[2], aliases);
      }
      return buildEntry(english, vi, pos, aliases);
    }
    return null;
  }

  // 2. "English (pos) Vietnamese" or "A = B = C (pos) Vietnamese"
  const posMatch = cleaned.match(POS_SPLIT_RE);
  if (posMatch) {
    return buildEntry(posMatch[1], posMatch[3], posMatch[2]);
  }

  // 3. Colon-separated: "A = B : nghĩa" or "word (n) : nghĩa"
  const colon = cleaned.search(/[:：]/);
  if (colon > 0) {
    const left = cleaned.slice(0, colon).trim();
    const right = cleaned.slice(colon + 1).trim();
    const leftPos = left.match(
      new RegExp(`^(.+?)\\s*\\(\\s*(${POS_TOKEN})\\s*\\.?\\s*\\)$`, "i"),
    );
    if (leftPos) {
      return buildEntry(leftPos[1], right, leftPos[2]);
    }
    const rightPos = right.match(
      new RegExp(`^\\(\\s*(${POS_TOKEN})\\s*\\.?\\s*\\)\\s*(.+)$`, "i"),
    );
    if (rightPos) {
      return buildEntry(left, rightPos[2], rightPos[1]);
    }
    return buildEntry(left, right);
  }

  return null;
}

export function entryIdentity(word) {
  return JSON.stringify([
    word.en.trim().toLowerCase(),
    word.vi.trim().toLowerCase(),
  ]);
}

export function parsePhotoEntry(line) {
  const text = String(line || "").replace(LEADING_INDEX_RE, "").trim();
  const separated = text.replace(/\s+[–—-]\s+| {2,}/, "\t");
  return parsePastedEntry(text) || parsePastedEntry(separated);
}

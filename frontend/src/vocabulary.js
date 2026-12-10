export function parsePastedEntry(line) {
  let columns = line.split("\t");
  if (columns.length === 1) {
    const colon = line.search(/[:：]/);
    if (colon < 0) return null;
    columns = [line.slice(0, colon), line.slice(colon + 1)];
  }
  if (columns.length < 2 || columns.length > 4) return null;
  const [english, vi, pos = "", aliases = ""] = columns.map(value => value.trim());
  const [en, ...chain] = english.split(/[=＝]/).map(value => value.trim());
  if (!en || !vi || chain.some(term => !term)) return null;
  const seen = new Set([en.toLowerCase()]);
  const synonyms = [...chain, ...aliases.split(/[,，=＝]/)].map(term => term.trim())
    .filter(term => {
      const key = term.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join(", ");
  if (en.length > 180 || vi.length > 400 || pos.length > 30 || synonyms.length > 1500) return null;
  return { en, vi, pos, synonyms, clue: "" };
}

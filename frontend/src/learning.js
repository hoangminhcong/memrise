// A turn advances on an introduction or an answer. Feedback cards do not consume a turn.
export const timing = {
  feedback: 1300,
  speedFeedback: 1300,
  speedRefill: 650,
  speedQuestion: 6000,
  countdown: 1000,
};
export const example = [
  ["purchase", "sự mua hàng, món hàng", "n", "acquisition, buy"],
  ["repair", "sửa chữa", "v", "fix, mend"],
  ["approach", "tiến đến, tiếp cận", "v", "move toward, come near"],
  ["hand out", "phân phát", "phr v", "distribute, present"],
  ["fold", "gấp (giấy, quần áo)", "v", "crease, bend"],
];
const spares = [
  ["deliver", "giao hàng, phân phối", "/dɪˈɫɪvɝ/"],
  ["inspect", "kiểm tra, thanh tra", "/ˌɪnˈspɛkt/"],
  ["arrange", "sắp xếp, bố trí", "/ɝˈeɪndʒ/"],
  ["replace", "thay thế", "/ˌɹiˈpɫeɪs/"],
  ["assemble", "lắp ráp, tập hợp", "/əˈsɛmbəɫ/"],
  ["adjust", "điều chỉnh", "/əˈdʒəst/"],
].map(([en, vi, ipa], i) => ({ id: -1 - i, en, vi, ipa, pos: "v" }));

export function refreshStudyWords(session, pool) {
  const current = new Map([...spares, ...pool].map((w) => [w.id, w]));
  session.words = session.words.map((w) => ({
    ...w,
    ...current.get(w.id),
    level: w.level,
  }));
  if (session.task?.options)
    session.task.options = session.task.options.map(
      (w) => current.get(w.id) || w,
    );
  return session;
}

export function shuffle(items) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export const normalize = (value) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

function options(word, pool, field, speed = false) {
  const seen = new Set([normalize(word[field])]);
  const other = field === "en" ? "vi" : "en";
  const ordered = speed
    ? [...shuffle(pool), ...shuffle(spares)]
    : shuffle([...pool, ...spares]);
  const candidates = ordered.filter((item) => {
    const key = normalize(item[field]);
    if (seen.has(key) || normalize(item[other]) === normalize(word[other]))
      return false;
    seen.add(key);
    return true;
  });
  return shuffle([word, ...candidates.slice(0, 3)]);
}
function quiz(word, pool) {
  const lv = word.level;
  let prompt = "vi",
    field = "en",
    kind = "mc";
  if (lv < 3) {
    const audio = Math.random() < [0.55, 0.35, 0.65][lv];
    prompt = audio ? "audio" : lv === 0 ? "vi" : "en";
    field = lv === 0 ? "en" : "vi";
  } else if (lv === 4) {
    if (Math.random() < 0.6) {
      kind = "typing";
      prompt = Math.random() < 0.35 ? "audio" : "vi";
    } else {
      prompt = "en";
      field = "vi";
    }
  } else if (lv === 5) kind = "typing";
  return {
    kind,
    prompt,
    field,
    id: word.id,
    options: kind === "mc" ? options(word, pool, field) : [],
  };
}
export function nextBatch(words) {
  const first = words.findIndex((w) => w.level < 6);
  if (first < 0) return [];
  const batch = words[first].batch;
  if (batch != null) return words.filter((w) => w.batch === batch);
  const start = first - (first % 5);
  return words.slice(start, start + 5);
}
export function startRound(batch, round, pool) {
  const ids = batch.map((w) => w.id);
  const order = round === 1 ? ids : shuffle(ids);
  const s = {
    round,
    words: batch.map((w) => ({
      ...w,
      level: (round - 1) * 3,
      last: -99,
      gap: 0,
      retry: false,
    })),
    pending: round === 1 ? [...order] : order.slice(4),
    active: round === 1 ? [] : order.slice(0, 4),
    intro: [],
    turn: 0,
    last: null,
    correct: 0,
    mistakes: 0,
    phase: "",
    task: null,
  };
  return next(s, pool);
}
function activate(s, n) {
  const ids = s.pending.splice(0, n);
  s.active.push(...ids);
  if (s.round === 1) s.intro.push(...ids);
}
function prepare(s) {
  if (s.round === 2) {
    activate(s, 4 - s.active.length);
    return;
  }
  if (s.intro.length || !s.pending.length) return;
  const active = s.words.filter((w) => s.active.includes(w.id));
  if (!s.turn) activate(s, 2);
  else if (!active.some((w) => w.level === 0)) {
    const done = s.words.filter((w) => w.level === 3).length;
    if (
      (s.pending.length >= 2 && active.length < 4) ||
      (s.pending.length === 1 && (done >= 2 || active.length <= 2))
    )
      activate(s, 1);
  }
}
function choose(s) {
  const active = s.active.map((id) => s.words.find((w) => w.id === id));
  const oldest = (a, b) => a.last - b.last || a.level - b.level;
  const ready = active.filter((w) => s.turn + 1 - w.last >= w.gap).sort(oldest);
  if (!ready.length)
    return active.filter((w) => w.id !== s.last).sort(oldest)[0] || active[0];
  const priority =
    (s.round === 1 && ready.find((w) => w.level === 0)) ||
    ready.find((w) => w.retry);
  if (priority) return priority;
  if (active.length >= 4 && ready.length >= 2 && ready[0].last >= 0) {
    const top = ready.filter((w) => w.last <= ready[0].last + 1).slice(0, 2);
    return top[Math.floor(Math.random() * top.length)];
  }
  return ready[0];
}
export function next(previous, pool) {
  const s = structuredClone(previous);
  if (s.phase === "feedback" && !s.feedback.ok) {
    s.phase = "correction";
    return s;
  }
  if (s.correct === s.words.length * 3) {
    s.phase = "finished";
    s.completedAt = Date.now();
    return s;
  }
  prepare(s);
  if (s.intro.length) {
    const id = s.intro.shift(),
      word = s.words.find((w) => w.id === id);
    word.last = ++s.turn;
    word.gap = 2;
    s.last = id;
    s.phase = "card";
    s.task = { id };
  } else {
    s.phase = "question";
    s.task = quiz(choose(s), pool);
  }
  return s;
}
export function grade(previous, answer) {
  if (previous.phase !== "question") return previous;
  const s = structuredClone(previous),
    w = s.words.find((w) => w.id === s.task.id);
  const ok =
    s.task.kind === "typing"
      ? normalize(String(answer ?? "")) === normalize(w.en)
      : answer === w.id;
  w.last = ++s.turn;
  s.last = w.id;
  w.gap = ok ? 3 : 2;
  w.retry = !ok;
  if (ok) {
    w.level++;
    s.correct++;
    if (w.level === s.round * 3)
      s.active = s.active.filter((id) => id !== w.id);
  } else s.mistakes++;
  s.phase = "feedback";
  s.feedback = { ok, answer };
  return s;
}
export function startSpeed(words) {
  return {
    queue: shuffle(words),
    index: 0,
    lives: 3,
    correct: 0,
    phase: "countdown",
    count: 3,
  };
}
export function speedNext(s, pool) {
  if (!s.lives || s.index === s.queue.length)
    return { ...s, phase: "finished", completedAt: Date.now() };
  const w = s.queue[s.index];
  return {
    ...s,
    phase: "question",
    deadline: Date.now() + timing.speedQuestion,
    task: {
      id: w.id,
      kind: "mc",
      prompt: "vi",
      field: "en",
      options: options(w, pool, "en", true),
    },
  };
}
export function speedGrade(s, answer) {
  if (s.phase !== "question") return s;
  const remaining = Math.max(
    0,
    Math.min(1, (s.deadline - Date.now()) / timing.speedQuestion),
  );
  const accepted = remaining > 0 ? answer : null;
  const ok = accepted === s.task.id;
  return {
    ...s,
    phase: "feedback",
    index: s.index + 1,
    lives: s.lives - (ok ? 0 : 1),
    correct: s.correct + (ok ? 1 : 0),
    feedback: { ok, answer: accepted, remaining },
  };
}

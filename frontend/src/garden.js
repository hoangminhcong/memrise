import { createContext, useContext } from "react";
import { api } from "./api.js";

export const GardenContext = createContext(null);

export function useGarden() {
  const garden = useContext(GardenContext);
  if (!garden) throw new Error("Chưa khởi tạo dữ liệu Vườn Từ.");
  return garden;
}

export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export const PLANT_DESIGNS = [
  "tulip-amber",
  "tulip-coral",
  "bluebell",
  "lavender",
  "cactus",
];

export const gardenDesigns = [
  { title: "Từ vựng TOEIC", image: "flower-bed" },
  { title: "Từ vựng Giao tiếp", image: "flower-shelf" },
  { title: "Từ vựng IELTS", image: "seedling" },
];

export function getTodayIsoInVietnam(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VIETNAM_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function shiftIsoYmd(isoYmd, deltaDays) {
  const base = new Date(`${isoYmd}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoYmd;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function currentStreak(activity, today) {
  if (
    activity &&
    (activity.day === today || activity.day === shiftIsoYmd(today, -1))
  ) {
    return activity.streak;
  }
  return 0;
}

export function resolveCourseImage(title, image) {
  if (image && ["flower-bed", "flower-shelf", "seedling"].includes(image)) {
    return image;
  }
  const lower = String(title || "").toLocaleLowerCase("vi");
  const matched = gardenDesigns.find(
    (d) => d.title.toLocaleLowerCase("vi") === lower,
  );
  if (matched) return matched.image;
  if (lower.includes("giao tiếp") || lower.includes("giao tiep")) {
    return "flower-shelf";
  }
  if (lower.includes("ielts")) return "seedling";
  return "flower-bed";
}

function normalizePot(pot, index) {
  const fallbackDesign =
    PLANT_DESIGNS[
      Math.abs(Number(pot.id) || index) % PLANT_DESIGNS.length
    ];
  return {
    ...pot,
    plantDesign: PLANT_DESIGNS.includes(pot.plantDesign)
      ? pot.plantDesign
      : fallbackDesign,
    learnedSteps:
      typeof pot.learnedSteps === "number"
        ? pot.learnedSteps
        : (pot.bloomed || 0) * 6,
  };
}

function normalizeCourse(course) {
  return {
    ...course,
    image: resolveCourseImage(course.title, course.image),
    pots: (course.pots || []).map(normalizePot),
  };
}

function activityKey(accountId) {
  return `vuontu:activity:${accountId || "guest"}`;
}

function readLocalActivity(accountId) {
  try {
    const raw = localStorage.getItem(activityKey(accountId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalActivity(accountId, activity) {
  try {
    if (activity) {
      localStorage.setItem(activityKey(accountId), JSON.stringify(activity));
    }
  } catch {
    /* Storage can be disabled in private browsing. */
  }
  return activity;
}

function bumpLocalActivity(accountId, completedAt = Date.now()) {
  const day = getTodayIsoInVietnam(new Date(completedAt));
  const current = readLocalActivity(accountId);
  if (!current) {
    return writeLocalActivity(accountId, { day, streak: 1, longestStreak: 1 });
  }
  if (day <= current.day) return current;
  const streak =
    current.day === shiftIsoYmd(day, -1) ? (current.streak || 0) + 1 : 1;
  const longestStreak = Math.max(current.longestStreak || 0, streak);
  return writeLocalActivity(accountId, { day, streak, longestStreak });
}

function titleOf(value) {
  const title = String(value || "").trim();
  if (!title || title.length > 120) {
    throw new Error("Nhập tên từ 1 đến 120 ký tự.");
  }
  return title;
}

function sanitizeEntries(entries) {
  return entries.map((w) => {
    const en = String(w.en || "").trim();
    const vi = String(w.vi || "").trim();
    if (!en || !vi) {
      throw new Error("Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.");
    }
    return {
      en,
      vi,
      pos: String(w.pos || "").trim(),
      ipa: w.ipa == null ? null : String(w.ipa).trim(),
      synonyms: String(w.synonyms || "").trim(),
      clue: String(w.clue || "").trim(),
    };
  });
}

export function createGardenRepository(accountId) {
  return {
    async getLibrary() {
      try {
        const data = await api("/library");
        const activity =
          writeLocalActivity(accountId, data?.activity) ||
          readLocalActivity(accountId);
        return {
          courses: (data?.courses || []).map(normalizeCourse),
          activity,
        };
      } catch (err) {
        if (err.status && err.status !== 404) throw err;
        const courses = await api("/courses");
        return {
          courses: (courses || []).map(normalizeCourse),
          activity: readLocalActivity(accountId),
        };
      }
    },

    async listWords(potId) {
      return api("/pots/" + encodeURIComponent(potId) + "/words");
    },

    async createCourse(title, image) {
      const cleanTitle = titleOf(title);
      return api("/courses", {
        title: cleanTitle,
        image: resolveCourseImage(cleanTitle, image),
      });
    },

    async createPot(courseId, title, entries) {
      return api("/courses/" + encodeURIComponent(courseId) + "/pots", {
        title: titleOf(title),
        words: sanitizeEntries(entries),
      });
    },

    async appendWords(potId, entries) {
      return api("/pots/" + encodeURIComponent(potId) + "/words", {
        words: sanitizeEntries(entries),
      });
    },

    async rename(scope, id, title) {
      const prefix = scope === "course" ? "/courses/" : "/pots/";
      await api(prefix + encodeURIComponent(id) + "/title", {
        title: titleOf(title),
      });
    },

    async remove(scope, id) {
      const prefix = scope === "course" ? "/courses/" : "/pots/";
      await api(prefix + encodeURIComponent(id) + "/delete", {});
    },

    async setSynonyms(wordId, synonyms) {
      await api("/words/" + encodeURIComponent(wordId) + "/synonyms", {
        synonyms: String(synonyms || "").trim(),
      });
    },

    async recordPractice(completedAt = Date.now()) {
      const local = bumpLocalActivity(accountId, completedAt);
      try {
        const remote = await api("/activity", {
          completedAt: new Date(completedAt).toISOString(),
        });
        return writeLocalActivity(accountId, remote) || local;
      } catch (err) {
        if (err.status === 404) return local;
        throw err;
      }
    },

    async saveRound(potId, round, wordIds, completedAt = Date.now()) {
      await api("/pots/" + encodeURIComponent(potId) + "/rounds", {
        round,
        words: wordIds,
        completedAt: new Date(completedAt).toISOString(),
      });
      bumpLocalActivity(accountId, completedAt);
    },

    async saveSpeed(potId, score, answered, attemptId, completedAt = Date.now()) {
      if (answered < 1) return;
      await api("/pots/" + encodeURIComponent(potId) + "/speed", {
        score,
        answered,
        attemptId,
        completedAt: new Date(completedAt).toISOString(),
      });
      bumpLocalActivity(accountId, completedAt);
    },

    async reschedule(potId, nextWitherAt) {
      await api("/pots/" + encodeURIComponent(potId) + "/wither-date", {
        nextWitherAt: new Date(nextWitherAt).toISOString(),
      });
    },
  };
}

const metaCache = new Map();

function normalizeTerm(term) {
  return String(term || "").trim().toLowerCase().replaceAll("’", "'");
}

export async function lookupWordMeta(terms, signal) {
  const uniqueTerms = [
    ...new Set(terms.map((t) => String(t || "").trim()).filter(Boolean)),
  ];
  const result = {};
  const missing = [];

  for (const term of uniqueTerms) {
    const cached = metaCache.get(normalizeTerm(term));
    if (cached) {
      result[term] = { en: term, ipa: cached.ipa, pos: cached.pos };
    } else {
      missing.push(term);
    }
  }

  if (missing.length > 0) {
    const slice = missing.slice(0, 500);
    let entries = null;
    try {
      entries = await api("/import/word-meta", { words: slice }, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      const ipas = await api("/import/pronunciations", { words: slice }, signal);
      entries = Object.fromEntries(
        Object.entries(ipas || {}).map(([k, ipa]) => [k, { ipa, pos: "" }]),
      );
    }
    for (const term of slice) {
      const found = entries?.[term];
      const meta = {
        en: term,
        ipa:
          typeof found === "string"
            ? found
            : (found?.ipa ?? ""),
        pos: typeof found === "object" && found ? (found.pos ?? "") : "",
      };
      metaCache.set(normalizeTerm(term), meta);
      result[term] = meta;
    }
  }

  return result;
}

export async function lookupReadings(terms, signal) {
  const metas = await lookupWordMeta(terms, signal);
  return Object.fromEntries(
    terms.map((term) => {
      const trimmed = String(term || "").trim();
      return [term, metas[trimmed]?.ipa ?? ""];
    }),
  );
}

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  BookOpen,
  Flame,
  Flower2,
  Pencil,
  Plus,
  Sparkles,
  Sprout,
  Trash2,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { api } from "./api";
import {
  GardenContext,
  createGardenRepository,
  getTodayIsoInVietnam,
  lookupWordMeta,
  shiftIsoYmd,
} from "./garden";
import { example } from "./learning";
import Study from "./Study";
import ImageScan from "./ImageScan";
import { entryIdentity } from "./vocabulary";
import Plant from "./Plant";
import { GardenDialog, PotCard } from "./PotCard";
import { GardenArt, GardenBanner, GardenCollection } from "./GardenLibrary";
import { flowerStage, flowerLabels, vietnamDate } from "./flowers";
import "./style.css";

const route = () => location.hash.slice(1).split("/").filter(Boolean);
const go = (path) => {
  location.hash = path;
};

function Auth({ onAuth }) {
  const [savedEmail] = useState(() => {
    try {
      return localStorage.getItem("vuontu:login-email") || "";
    } catch {
      return "";
    }
  });
  const [remember, setRemember] = useState(Boolean(savedEmail));
  const [visible, setVisible] = useState(false);
  const [register, mode] = useState(false);
  const [error, err] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    err("");
    try {
      const credentials = Object.fromEntries(new FormData(e.currentTarget));
      const account = await api(
        "/auth/" + (register ? "register" : "login"),
        credentials,
      );
      if (!register) {
        try {
          if (remember) localStorage.setItem("vuontu:login-email", account.email);
          else localStorage.removeItem("vuontu:login-email");
        } catch {
          /* Autofill also works without local storage. */
        }
        if (
          remember &&
          window.PasswordCredential &&
          navigator.credentials?.store
        ) {
          try {
            const login = new PasswordCredential({
              id: account.email,
              password: credentials.password,
            });
            navigator.credentials.store(login).catch(() => {});
          } catch {
            /* Use the browser's normal password-manager prompt. */
          }
        }
      }
      onAuth(account);
    } catch (ex) {
      err(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="auth-art">
        <div className="garden-scenery" aria-hidden="true" />
        <span className="garden-brand auth-brand">
          <Flower2 size={16} aria-hidden="true" /> Vườn Từ
        </span>
        <div className="auth-showcase">
          <div className="auth-sun" aria-hidden="true">
            <GardenArt name="flower-shelf" />
          </div>
          <h2>Gieo hạt từ vựng, chăm cây nở hoa mỗi ngày</h2>
          <div className="auth-highlights" aria-hidden="true">
            <span>
              <Sprout size={15} /> 5 loài hoa sinh động
            </span>
            <span>
              <Sparkles size={15} /> Quét vở bằng AI
            </span>
            <span>
              <Flame size={15} /> Speed Review &amp; Streak
            </span>
          </div>
        </div>
        <div className="art-footer">Học từ vựng Anh – Việt theo nhịp tự nhiên</div>
      </section>
      <section className="auth-pane">
        <div className="auth-form">
          <div className="tabs">
            {["Đăng nhập", "Đăng ký"].map((v, i) => (
              <button
                type="button"
                key={v}
                className={Number(register) === i ? "active" : ""}
                onClick={() => {
                  mode(!!i);
                  setVisible(false);
                  err("");
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <h1>{register ? "Tạo tài khoản" : "Đăng nhập"}</h1>
          <form
            key={register ? "register" : "login"}
            method="post"
            autoComplete="on"
            onSubmit={submit}
          >
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                defaultValue={register ? "" : savedEmail}
                required
                maxLength={254}
                placeholder="ban@example.com"
              />
            </label>
            <div>
              <label htmlFor="auth-password">Mật khẩu</label>
              <div className="password-field">
                <input
                  id="auth-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder={register ? "Ít nhất 8 ký tự" : ""}
                />
                <button
                  type="button"
                  aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  aria-pressed={visible}
                  onClick={() => setVisible((v) => !v)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="21"
                    height="21"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                  >
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {visible && <path d="m3 3 18 18" />}
                  </svg>
                </button>
              </div>
            </div>
            {!register && (
              <label className="remember-login">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Lưu mật khẩu trên trình duyệt này
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="garden-create auth-submit" disabled={busy}>
              {busy
                ? "Đang xử lý…"
                : register
                  ? "Tạo tài khoản"
                  : "Mở Vườn Từ"}{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

function usePronunciations(rows) {
  const [known, setKnown] = useState(() => new Map());
  const missing = new Set(
    rows
      .filter((w) => !(w.ipa && w.ipa.trim()))
      .map((w) => w.en.trim())
      .filter((en) => en && !known.has(en)),
  );
  const batch = JSON.stringify([...missing].slice(0, 500));
  useEffect(() => {
    const words = JSON.parse(batch);
    if (!words.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await lookupWordMeta(words, controller.signal);
        if (!controller.signal.aborted) {
          setKnown((prev) => new Map([...prev, ...Object.entries(found)]));
        }
      } catch {
        // Saving also resolves missing IPA locally on the server.
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [batch]);
  return known;
}

function Creator({
  type,
  course,
  pot,
  initialTitle = "",
  existing = [],
  garden,
  close,
  created,
}) {
  const dialog = useRef(null);
  const titleInput = useRef(null);
  const append = type === "append";
  const wordForm = type !== "course";
  const heading = append
    ? "Nhập từ vào " + pot.title
    : wordForm
      ? "Tạo chậu cây"
      : "Tạo vườn cây";
  const capacity = 500 - (append ? existing.length : 0);
  const [rows, setRows] = useState(
    append ? [] : [{ en: "", vi: "", pos: "", clue: "" }],
  );
  const [err, error] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const pronunciations = usePronunciations(rows);

  function mergeScan(words) {
    setRows((current) => {
      const entered = current.filter((w) => Object.values(w).some(Boolean));
      const seen = new Set(
        [...(append ? existing : []), ...entered].map(entryIdentity),
      );
      const fresh = words.filter((w) => {
        const key = entryIdentity(w);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [...entered, ...fresh];
    });
  }

  function edit(i, field, v) {
    setRows((prev) =>
      prev.map((w, j) => {
        if (i !== j) return w;
        if (
          field === "en" &&
          w.en.trim().toLowerCase() !== v.trim().toLowerCase()
        )
          return { ...w, en: v, ipa: null };
        return { ...w, [field]: v };
      }),
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (
      busy ||
      scanning ||
      (wordForm && (!rows.length || rows.length > capacity))
    )
      return;
    setBusy(true);
    error("");
    const title = new FormData(e.target).get("title");
    const preparedRows = wordForm
      ? rows.map((w) => {
          const meta = pronunciations.get(w.en.trim());
          return {
            ...w,
            ipa: w.ipa ?? meta?.ipa ?? "",
            pos: w.pos?.trim() ? w.pos : (meta?.pos ?? ""),
          };
        })
      : rows;
    try {
      const id = append
        ? await garden.appendWords(pot.id, preparedRows)
        : wordForm
          ? await garden.createPot(course.id, title, preparedRows)
          : await garden.createCourse(title);
      created(id);
    } catch (ex) {
      error(ex.message);
      setBusy(false);
    }
  }

  useEffect(() => {
    dialog.current.showModal();
    titleInput.current?.focus({ preventScroll: true });
  }, []);

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby="vocabulary-creator-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <span className="creator-symbol">
            <Sprout size={22} aria-hidden="true" />
          </span>
          <h2 id="vocabulary-creator-title">{heading}</h2>
          <button
            type="button"
            className="creator-close"
            aria-label="Đóng"
            disabled={busy}
            onClick={close}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="creator-body">
          {!append && (
            <label>
              {type === "pot" ? "Tên chậu cây" : "Tên vườn cây"}
              <input
                ref={titleInput}
                name="title"
                defaultValue={initialTitle}
                required
                maxLength={120}
                placeholder={
                  type === "pot"
                    ? "Ví dụ: Từ vựng công sở"
                    : "Ví dụ: Từ vựng Giao tiếp"
                }
              />
            </label>
          )}
          {wordForm && (
            <>
              <ImageScan
                busy={busy}
                scanning={scanning}
                setScanning={setScanning}
                add={mergeScan}
              />
              <div className="row-title">
                <h3>Từ vựng ({rows.length})</h3>
                {!append && (
                  <button
                    type="button"
                    className="textbtn"
                    onClick={() =>
                      setRows([
                        ...rows.filter((w) => w.en || w.vi || w.pos),
                        ...example.map(([en, vi, pos, synonyms]) => ({
                          en,
                          vi,
                          pos,
                          clue: "",
                          synonyms,
                        })),
                      ])
                    }
                    disabled={rows.length > 495}
                  >
                    Thêm 5 từ mẫu
                  </button>
                )}
              </div>
              <div className="entry-list">
                {rows.map((word, i) => (
                  <div className="entry" key={i}>
                    <div className="entry-heading">
                      <strong>Từ {i + 1}</strong>
                      <button
                        type="button"
                        disabled={!append && rows.length === 1}
                        aria-label={"Bỏ từ " + (i + 1)}
                        onClick={() => setRows(rows.filter((_, j) => j !== i))}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>
                    {[
                      ["en", "Tiếng Anh", "appointment", 180, true],
                      ["vi", "Nghĩa tiếng Việt", "Cuộc hẹn", 400, true],
                      ["pos", "Từ loại", "Danh từ", 30, false],
                      ["clue", "Gợi ý", "Đặt lịch", 180, false],
                      ["synonyms", "Từ đồng nghĩa", "Meeting", 1500, false],
                    ].map(([key, name, placeholder, max, required]) => (
                      <label key={key}>
                        {name}
                        {required && (
                          <span className="creator-required" aria-hidden="true">
                            {" "}
                            *
                          </span>
                        )}
                        <input
                          aria-label={name + " " + (i + 1)}
                          placeholder={
                            key === "pos" &&
                            pronunciations.get(word.en.trim())?.pos
                              ? pronunciations.get(word.en.trim()).pos
                              : placeholder
                          }
                          maxLength={max}
                          required={required}
                          value={word[key] ?? ""}
                          onChange={(e) => edit(i, key, e.target.value)}
                        />
                      </label>
                    ))}
                    <label>
                      Phiên âm (IPA)
                      <input
                        aria-label={"IPA " + (i + 1)}
                        value={
                          word.ipa ??
                          pronunciations.get(word.en.trim())?.ipa ??
                          ""
                        }
                        placeholder={
                          pronunciations.get(word.en.trim())?.ipa === ""
                            ? "Chưa có trong từ điển"
                            : "Tự điền theo từ tiếng Anh"
                        }
                        maxLength={180}
                        onChange={(e) => edit(i, "ipa", e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="creator-add-word"
                disabled={rows.length >= capacity}
                onClick={() =>
                  setRows([...rows, { en: "", vi: "", pos: "", clue: "" }])
                }
              >
                <Plus size={17} aria-hidden="true" /> Thêm từ
              </button>
              {rows.length > capacity && (
                <p role="alert">
                  Chậu còn chỗ cho {capacity} từ. Hãy bỏ bớt{" "}
                  {rows.length - capacity} dòng trước khi lưu.
                </p>
              )}
            </>
          )}
          {err && <p role="alert">{err}</p>}
        </div>
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button
            disabled={
              busy ||
              scanning ||
              (wordForm && (!rows.length || rows.length > capacity))
            }
            className="primary"
          >
            {busy
              ? "Đang lưu…"
              : append
                ? "Thêm từ vào chậu"
                : "Lưu " + (wordForm ? "chậu cây" : "vườn cây")}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

function WitherSchedule({ pot, garden, onSaved }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const localDate = pot.nextWitherAt
    ? new Date(Date.parse(pot.nextWitherAt) + 7 * 3600000)
        .toISOString()
        .slice(0, 16)
    : "";
  async function submit(event) {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get("date");
    setError("");
    setSaving(true);
    try {
      await garden.reschedule(
        pot.id,
        new Date(date + ":00+07:00").toISOString(),
      );
      onSaved();
    } catch (ex) {
      setError(ex.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="wither-editor">
      <summary>Sửa ngày héo</summary>
      <form onSubmit={submit}>
        <label>
          Ngày và giờ héo (giờ Việt Nam)
          <input
            type="datetime-local"
            name="date"
            required
            defaultValue={localDate}
          />
        </label>
        <button disabled={saving}>{saving ? "Đang lưu…" : "Lưu lịch"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}

function Library({ account, logout }) {
  const garden = useMemo(
    () => createGardenRepository(account.id),
    [account.id],
  );
  const [path, setPath] = useState(route);
  const [library, setLibrary] = useState(null);
  const [words, setWords] = useState(null);
  const [revision, reload] = useState(0);
  const [modal, setModal] = useState("");
  const [initialTitle, setInitialTitle] = useState("");
  const [editing, setEditing] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [imported, setImported] = useState(null);
  const [error, setError] = useState("");

  const courseId = path[1] || "";
  const potId = path[3] || "";
  const mode = path[4];
  const courses = library?.courses;
  const course = courses?.find((x) => String(x.id) === String(courseId));
  const pot = course?.pots.find((p) => String(p.id) === String(potId));

  useEffect(() => {
    const refreshClock = () => setNow(Date.now());
    const deadlines = (courses || []).flatMap((c) =>
      c.pots
        .map((p) => Date.parse(p.nextWitherAt))
        .filter((time) => time > now),
    );
    const tomorrow = shiftIsoYmd(getTodayIsoInVietnam(new Date(now)), 1);
    const midnight = Date.parse(tomorrow + "T00:00:00+07:00");
    const nextDue = deadlines.reduce((a, b) => Math.min(a, b), midnight);
    const delay = Math.min(Math.max(nextDue - Date.now(), 0), 2147483647);
    const timer = setTimeout(refreshClock, delay);
    window.addEventListener("focus", refreshClock);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refreshClock);
    };
  }, [courses, now]);

  const stage = pot && flowerStage(pot, now);

  useEffect(() => {
    const nav = () => {
      setPath(route());
      setModal("");
      setEditing(null);
      setError("");
    };
    window.addEventListener("hashchange", nav);
    return () => window.removeEventListener("hashchange", nav);
  }, []);

  useEffect(() => {
    let live = true;
    garden
      .getLibrary()
      .then((data) => {
        if (live) setLibrary(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [garden, revision, path.join("/")]);

  useEffect(() => {
    let live = true;
    setWords(null);
    if (potId) {
      garden
        .listWords(potId)
        .then((data) => {
          if (live) setWords({ potId, mode, data });
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [garden, potId, revision, mode]);

  const base = "/courses/" + courseId;
  const detail = base + "/pots/" + potId;
  const pool =
    words?.potId === potId && words.mode === mode ? words.data : null;

  if (pot && pool && ["learn", "speed"].includes(mode)) {
    return (
      <GardenContext.Provider value={garden}>
        <Study
          key={[potId, mode, revision].join("-")}
          account={account}
          course={course}
          pot={pot}
          pool={pool}
          mode={mode}
          garden={garden}
          leave={() => go(detail)}
          restart={() => {
            setWords(null);
            reload((n) => n + 1);
          }}
        />
      </GardenContext.Provider>
    );
  }

  function created(id) {
    setModal("");
    reload((n) => n + 1);
    if (modal === "append") {
      setImported({ potId, count: id });
      return;
    }
    go(modal === "course" ? "/courses/" + id : base + "/pots/" + id);
  }

  const loading = !courses || (pot && !pool);

  return (
    <GardenContext.Provider value={garden}>
      <div className="garden-shell">
      <GardenBanner
        account={account}
        library={library}
        course={course}
        pot={pot}
        now={now}
        logout={logout}
      />
      <main className="garden-content">
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              type="button"
              onClick={() => {
                setError("");
                reload((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </p>
        )}
        {loading ? (
          <p>Đang tải…</p>
        ) : (courseId && !course) || (potId && !pot) ? (
          <section className="blank">
            <h2>Không tìm thấy mục này</h2>
            <a href="#/courses">Về thư viện</a>
          </section>
        ) : pot ? (
          <>
            <div className="learnbar">
              <div className="learnbar-status">
                <div className="learnbar-summary">
                  <span
                    className="learnbar-stage"
                    data-wilted={stage === 7 || undefined}
                  >
                    <Sprout size={16} aria-hidden="true" />{" "}
                    {flowerLabels[stage]}
                  </span>
                  <strong>
                    {pot.bloomed} / {pot.total} từ đã học xong
                  </strong>
                </div>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label="Tiến độ học từ trong chậu"
                  aria-valuenow={pot.bloomed}
                  aria-valuemax={pot.total || 1}
                >
                  <i
                    style={{
                      width: (100 * pot.bloomed) / (pot.total || 1) + "%",
                    }}
                  />
                </div>
                {stage === 4 || stage === 5 ? (
                  <p>
                    Thắng {2 - (pot.reviewWins || 0)} lượt Speed Review nữa để
                    hoa nở.
                  </p>
                ) : stage === 7 ? (
                  <p>Thắng một lượt Speed Review để hoa tươi lại.</p>
                ) : null}
                {stage >= 6 && (
                  <>
                    {pot.nextWitherAt && (
                      <p>
                        {stage === 7 ? "Đã héo lúc " : "Sẽ héo lúc "}
                        {vietnamDate(pot.nextWitherAt)} (giờ Việt Nam)
                      </p>
                    )}
                    <WitherSchedule
                      key={pot.id + ":" + pot.nextWitherAt}
                      pot={pot}
                      garden={garden}
                      onSaved={() => reload((n) => n + 1)}
                    />
                  </>
                )}
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="garden-press practice-speed"
                  disabled={!pot.total}
                  onClick={() => go(detail + "/speed")}
                >
                  <Zap size={17} aria-hidden="true" />{" "}
                  {stage === 7 ? "Tưới hoa · Speed Review" : "Speed Review"}
                </button>
                <button
                  type="button"
                  className="garden-press practice-start"
                  disabled={!pot.total}
                  onClick={() => go(detail + "/learn")}
                >
                  Học bình thường <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="section-title word-section-title">
              <h2 id="pot-words-title">Từ trong chậu</h2>
              <div className="actions">
                <span className="word-record">
                  <Trophy size={15} aria-hidden="true" /> Kỷ lục tốc độ ·{" "}
                  {pot.best} điểm
                </span>
                <button
                  type="button"
                  className="garden-press"
                  onClick={() => setModal("append")}
                >
                  <BookOpen size={17} aria-hidden="true" /> Nhập từ vựng
                </button>
              </div>
            </div>
            {imported?.potId === potId && (
              <p role="status">
                {imported.count
                  ? "Đã thêm " + imported.count + " từ vào chậu."
                  : "Các từ này đã có trong chậu."}
              </p>
            )}
            <table className="word-table" aria-labelledby="pot-words-title">
              <thead>
                <tr>
                  <th scope="col">Tiếng Anh</th>
                  <th scope="col">Nghĩa</th>
                  <th scope="col">Từ đồng nghĩa</th>
                  <th scope="col" aria-label="Cấp độ">
                    <Sprout size={16} aria-hidden="true" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {pool.map((w) => (
                  <tr key={w.id}>
                    <th scope="row">
                      {w.en}{" "}
                      {w.pos && <span className="word-pos">{w.pos}</span>}
                      {w.ipa && <small className="word-ipa">{w.ipa}</small>}
                    </th>
                    <td>{w.vi}</td>
                    <td>
                      <button
                        type="button"
                        className="synonym-cell"
                        aria-label={"Sửa từ đồng nghĩa của " + w.en}
                        onClick={() =>
                          setEditing({ action: "synonyms", item: w })
                        }
                      >
                        <span>{w.synonyms || "—"}</span>
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                    </td>
                    <td className="word-level">
                      <span role="img" aria-label={"Cấp " + w.level + "/6"}>
                        {w.level === 6 ? "🌼" : w.level === 3 ? "🌱" : "·"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : course ? (
          <>
            <div className="section-title course-heading">
              <h2>Các chậu cây</h2>
              <div className="actions">
                <button
                  type="button"
                  className="garden-command"
                  onClick={() =>
                    setEditing({
                      scope: "course",
                      action: "title",
                      item: course,
                    })
                  }
                >
                  <Pencil size={15} aria-hidden="true" /> Đổi tên vườn cây
                </button>
                <button
                  type="button"
                  className="garden-command garden-delete"
                  onClick={() =>
                    setEditing({
                      scope: "course",
                      action: "delete",
                      item: course,
                    })
                  }
                >
                  <Trash2 size={16} aria-hidden="true" /> Xóa vườn cây
                </button>
                <button
                  type="button"
                  className="garden-create"
                  onClick={() => setModal("pot")}
                >
                  <Plus size={18} aria-hidden="true" /> Tạo chậu cây
                </button>
              </div>
            </div>
            {!course.pots.length ? (
              <section className="blank">
                <Plant level={1} />
                <h3>Chưa có chậu cây</h3>
                <p>Thêm một chậu cây và nhập các từ muốn học.</p>
              </section>
            ) : (
              <div className="pot-grid">
                {course.pots.map((item) => (
                  <PotCard
                    key={item.id}
                    pot={item}
                    href={"#" + base + "/pots/" + item.id}
                    now={now}
                    edit={(action, potItem) =>
                      setEditing({ action, item: potItem })
                    }
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <GardenCollection
            courses={courses}
            now={now}
            create={(title) => {
              setInitialTitle(title);
              setModal("course");
            }}
          />
        )}
      </main>
      {editing && (
        <GardenDialog
          {...editing}
          garden={garden}
          now={now}
          close={() => setEditing(null)}
          saved={() => {
            if (editing.scope === "course" && editing.action === "delete") {
              go("/courses");
            }
            setEditing(null);
            reload((n) => n + 1);
          }}
        />
      )}
      {modal && (
        <Creator
          type={modal}
          initialTitle={modal === "course" ? initialTitle : ""}
          course={course}
          pot={pot}
          existing={pool || []}
          garden={garden}
          close={() => setModal("")}
          created={created}
        />
      )}
    </div>
    </GardenContext.Provider>
  );
}

function App() {
  const [account, setAccount] = useState(undefined);
  const [error, setError] = useState("");

  function load() {
    setError("");
    api("/auth/me")
      .then(setAccount)
      .catch((e) =>
        e.status === 401 ? setAccount(null) : setError(e.message),
      );
  }

  useEffect(() => {
    load();
    const expired = () => setAccount(null);
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);

  async function logout() {
    try {
      await api("/auth/logout", {});
      go("/courses");
      setAccount(null);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="word-garden">
      {error ? (
        <main className="garden-shell">
          <section className="blank">
            <p role="alert">{error}</p>
            <button type="button" className="garden-create" onClick={load}>
              Kết nối lại
            </button>
          </section>
        </main>
      ) : account === undefined ? (
        <main className="garden-shell">
          <section className="blank">Đang mở Vườn Từ…</section>
        </main>
      ) : account ? (
        <Library account={account} logout={logout} />
      ) : (
        <Auth onAuth={setAccount} />
      )}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);

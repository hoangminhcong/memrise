import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import {
  nextBatch,
  startRound,
  next,
  grade,
  startSpeed,
  speedNext,
  speedGrade,
  shuffle,
  timing,
} from "./learning";

function Speaker({ small = false, play }) {
  return (
    <button
      type="button"
      className={small ? "speaker small" : "speaker"}
      onClick={play}
      aria-label="Nghe lại phát âm"
    >
      <span className="cone" />
      <span className="waves" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </button>
  );
}
function useSpeech(word, shouldPlay, trigger) {
  const audio = useRef(null),
    [issue, setIssue] = useState("");
  const play = useCallback(() => {
    if (!word) return;
    audio.current?.pause();
    setIssue("");
    const player = new Audio("/api/words/" + word.id + "/audio");
    audio.current = player;
    player.play().catch((e) => {
      if (audio.current === player && e.name !== "AbortError")
        setIssue(
          e.name === "NotAllowedError"
            ? "Bấm loa để nghe phát âm."
            : "Chưa tải được phát âm. Bấm loa để thử lại.",
        );
    });
  }, [word?.id]);
  useEffect(() => {
    setIssue("");
    if (shouldPlay) play();
    return () => {
      audio.current?.pause();
      audio.current = null;
    };
  }, [play, trigger, shouldPlay]);
  return { play, issue };
}
function restore(key, batch, round, pool) {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    if (
      s?.round === round &&
      s.words.map((w) => w.id).join() === batch.map((w) => w.id).join() &&
      ["card", "question", "feedback", "correction", "finished"].includes(
        s.phase,
      )
    )
      return s;
  } catch {
    /* A fresh session still works when storage is unavailable. */
  }
  return startRound(batch, round, pool);
}
export default function Study(props) {
  if (props.mode === "learn" && props.pool.length && props.pool.every(w => w.level === 6))
    return <RepeatStudy {...props}/>;
  return <StudyRound {...props}/>;
}

function RepeatStudy(props) {
  const key = "vuontu:repeat:" + props.account.id + ":" + props.pot.id;
  const [levels, setLevels] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  });
  const pending = useRef(levels);
  const pool = React.useMemo(() => props.pool.map(w => ({ ...w, level: levels[w.id] || 0 })), [props.pool, levels]);
  const saveRound = useCallback((s) => {
    const updated = { ...levels };
    for (const word of s.words) updated[word.id] = 3 * s.round;
    pending.current = props.pool.every(w => updated[w.id] === 6) ? {} : updated;
    try { localStorage.setItem(key, JSON.stringify(pending.current)); } catch {}
  }, [levels, key, props.pool]);
  const batch = nextBatch(pool);
  return <StudyRound {...props} key={batch[0]?.id + ":" + batch[0]?.level} pool={pool}
    savePractice={saveRound} restart={() => setLevels(pending.current)} />;
}

function StudyRound({
  account,
  course,
  pot,
  pool,
  mode,
  leave,
  restart,
  savePractice,
}) {
  const speed = mode === "speed",
    batch = nextBatch(pool),
    round = batch[0]?.level === 3 ? 2 : 1;
  const key = (savePractice ? "vuontu:repeat-round:" : "vuontu:1:") + account.id + ":" + pot.id;
  const [s, set] = useState(() =>
    speed
      ? { ...startSpeed(pool), attemptId: crypto.randomUUID() }
      : batch.length
        ? restore(key, batch, round, pool)
        : { phase: "complete" },
  );
  const [typed, type] = useState(""),
    [hint, setHint] = useState(0),
    [keys, help] = useState(false),
    [reveal, revealWord] = useState(false);
  const [saveState, save] = useState(""),
    [attempt, retry] = useState(0),
    [storageIssue, storageError] = useState(false);
  const input = useRef(null);
  const task = s.task || {},
    word = (speed ? pool : s.words || []).find((w) => w.id === task.id);
  const feedback = s.phase === "feedback",
    card = s.phase === "card" || s.phase === "correction";
  const question = s.phase === "question",
    typing = task.kind === "typing",
    listening = task.prompt === "audio";
  const automatic =
    !speed &&
    (card ||
      (question && ["audio", "en"].includes(task.prompt)) ||
      (feedback && s.feedback.ok && (s.round === 2 || task.field === "en")));
  const { play, issue } = useSpeech(
    word,
    automatic,
    s.phase + ":" + (s.turn ?? s.index),
  );
  const letters = React.useMemo(
    () =>
      word
        ? shuffle([
            ...new Set((word.en.toLowerCase() + "er").replace(/ /g, "")),
          ])
        : [],
    [word?.id],
  );
  function advance() {
    set((prev) => next(prev, pool));
  }
  function answer(value) {
    set((prev) => (speed ? speedGrade(prev, value) : grade(prev, value)));
  }
  useEffect(() => {
    if (!speed && s.words) {
      try {
        localStorage.setItem(key, JSON.stringify(s));
      } catch {
        storageError(true);
      }
    }
  }, [s, speed, key]);
  useEffect(() => {
    type("");
    setHint(0);
    revealWord(false);
    if (question && typing) input.current?.focus();
  }, [task.id, s.turn, s.index, s.phase === "question"]);
  useEffect(() => {
    let id;
    if (s.phase === "countdown")
      id = setTimeout(
        () =>
          set(s.count > 1 ? { ...s, count: s.count - 1 } : speedNext(s, pool)),
        timing.countdown,
      );
    else if (speed && question)
      id = setTimeout(
        () => set((prev) => (prev === s ? speedGrade(prev, null) : prev)),
        Math.max(0, s.deadline - Date.now()),
      );
    else if (feedback)
      id = setTimeout(
        () =>
          set((prev) =>
            prev !== s ? prev : speed ? speedNext(s, pool) : next(s, pool),
          ),
        speed
          ? timing.speedAnswer
          : s.feedback.ok
            ? timing.correct
            : timing.wrong,
      );
    return () => clearTimeout(id);
  }, [s, speed, pool]);
  useEffect(() => {
    if (s.phase !== "finished") return;
    if (savePractice) {
      savePractice(s);
      save("ok");
      return;
    }
    let live = true;
    save("pending");
    const url = "/pots/" + pot.id + (speed ? "/speed" : "/rounds");
    api(
      url,
      speed
        ? { score: s.correct * 200, answered: s.index, attemptId: s.attemptId }
        : { round: s.round, words: s.words.map((w) => w.id) },
    )
      .then(() => {
        if (live) save("ok");
      })
      .catch((e) => {
        if (live) save(e.message);
      });
    return () => {
      live = false;
    };
  }, [s, pot.id, speed, attempt, savePractice]);
  useEffect(() => {
    function hotkey(e) {
      if (e.repeat || e.isComposing || keys) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "r" &&
        !speed &&
        word
      ) {
        e.preventDefault();
        play();
        return;
      }
      if (e.key === "Enter" && nextEnabled) {
        e.preventDefault();
        advance();
      }
      if (e.key === "Enter" && typing && question && typed.trim()) {
        e.preventDefault();
        answer(typed);
      }
      if (!typing && question && /^[1-4]$/.test(e.key)) {
        const opt = task.options[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          answer(opt.id);
        }
      }
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  });
  const pct = s.words ? (100 * s.correct) / (s.words.length * 3) : 0;
  const clue = word?.clue && <span className="clue">{word.clue}</span>;
  const title = speed ? course.title : course.title + " – " + pot.title;
  const score = (s.correct || 0) * (speed ? 200 : s.round === 2 ? 100 : 50);
  const finished = s.phase === "finished" || s.phase === "complete";
  const more =
    !speed &&
    batch.length &&
    (s.round === 1 ||
      pool.some((w) => w.level < 6 && !batch.some((b) => b.id === w.id)));
  const nextEnabled = card || (!speed && feedback && !s.feedback.ok);
  const prompt = card
    ? ""
    : typing
      ? listening
        ? "Type what you hear"
        : "Type the correct translation"
      : listening
        ? task.field === "en"
          ? "Choose the answer you hear"
          : "Choose the translation for what you hear"
        : "Pick the correct answer";
  function nextSession() {
    try {
      if (!speed) localStorage.removeItem(key);
    } catch {}
    restart();
  }
  return (
    <main className={"session " + (speed ? "speed" : "normal")}>
      <header className="session-header">
        <div>
          <span className="mode-icon">{speed ? "⏱" : "🚀"}</span>
          <button onClick={leave} className="session-name">
            {title}
          </button>
          <button
            className="iconkey"
            aria-label="Phím tắt"
            onClick={() => help(!keys)}
          >
            ⌨
          </button>
          <button className="exit" onClick={leave} aria-label="Rời buổi học">
            ×
          </button>
        </div>
      </header>
      {keys && (
        <aside className="key-help">
          <button onClick={() => help(false)} aria-label="Đóng hướng dẫn">
            ×
          </button>
          <b>Phím tắt</b>
          <p>1–4 · Chọn đáp án</p>
          {!speed && (
            <>
              <p>Enter · Tiếp tục / kiểm tra</p>
              <p>Ctrl + R · Nghe lại</p>
            </>
          )}
        </aside>
      )}
      {s.phase === "countdown" ? (
        <div className="countdown" key={s.count} aria-live="polite">
          {s.count}
        </div>
      ) : finished ? (
        <section className="finish">
          <div className="finish-icon">
            {speed ? "ϟ" : s.round === 1 ? "🌱" : "🌼"}
          </div>
          <h1>
            {speed
              ? s.lives
                ? "Hoàn tất Speed Review"
                : "Đã hết tim"
              : s.phase === "complete"
                ? "Đã học xong các từ trong chậu"
                : s.round === 1
                  ? "Hoàn tất Round 1"
                  : "Hoàn tất Round 2"}
          </h1>
          {s.phase !== "complete" && (
            <>
              <p>
                {speed
                  ? s.correct +
                    " / " +
                    s.queue.length +
                    " từ đúng · " +
                    score +
                    " điểm"
                  : s.words.length +
                    " từ đạt cấp " +
                    3 * s.round +
                    "/6 · " +
                    s.mistakes +
                    " lần trả lời sai"}
              </p>
              {saveState === "pending" ? (
                <p>Đang lưu kết quả…</p>
              ) : saveState && saveState !== "ok" ? (
                <p role="alert">
                  {saveState}{" "}
                  <button onClick={() => retry((n) => n + 1)}>Lưu lại</button>
                </p>
              ) : null}
            </>
          )}
          <div className="actions">
            <button
              onClick={leave}
              disabled={s.phase === "finished" && saveState === "pending"}
            >
              Về chậu cây
            </button>
            {(speed || batch.length > 0) && (
              <button
                className="primary"
                disabled={saveState !== "ok"}
                onClick={nextSession}
              >
                {speed
                  ? "Chơi lại"
                  : !more ? "Học lại từ đầu"
                  : s.round === 1
                    ? "Vào Round 2 →"
                    : "Học nhóm từ tiếp theo →"}
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="practice">
          {speed ? (
            <>
              <div className="speed-meta">
                <span className="hearts" aria-label={s.lives + " tim"}>
                  {[1, 2, 3].map((i) => (
                    <i className={s.lives >= i ? "" : "lost"} key={i}>
                      ♥
                    </i>
                  ))}
                </span>
                <b>{score}</b>
              </div>
              <div className="time-track" aria-label="Thời gian còn lại">
                {question ? (
                  <i
                    key={s.index}
                    style={{ animationDuration: timing.speedQuestion + "ms" }}
                  />
                ) : (
                  <i />
                )}
              </div>
              <p className="correct-count">
                Correct: <b>{s.correct}</b>
              </p>
            </>
          ) : (
            <div className="study-meter">
              <div className="progress">
                <i style={{ width: pct + "%" }} />
              </div>
              <b>{score}</b>
            </div>
          )}
          <div className="practice-cols">
            <div className="question-body">
              {card ? (
                <div className="flashcard">
                  {s.phase === "correction" && (
                    <div className="error-line">
                      Đáp án của bạn{" "}
                      <b>
                        {s.feedback.answer == null
                          ? "Chưa trả lời"
                          : typing
                            ? s.feedback.answer
                            : task.options?.find(
                                (o) => o.id === s.feedback.answer,
                              )?.[task.field]}
                      </b>
                    </div>
                  )}
                  <label>English</label>
                  <h1>
                    {word.en} {word.pos && "(" + word.pos + ")"}
                  </h1>
                  {word.ipa && <p className="word-ipa">{word.ipa}</p>}
                  <hr />
                  <label>Vietnamese</label>
                  <h2>{word.vi}</h2>
                  {clue && (
                    <>
                      <hr />
                      <label>Attributes</label>
                      {clue}
                    </>
                  )}
                  <hr />
                  <label>Audio</label>
                  <Speaker small play={play} />
                </div>
              ) : (
                <>
                  {!speed && <h2 className="instruction">{prompt}</h2>}
                  <div className={listening ? "audio-layout" : ""}>
                    {listening ? (
                      <div className="listen">
                        <Speaker play={play} />
                        {clue}
                        {reveal && <strong>{word.en}</strong>}
                      </div>
                    ) : (
                      <div className="text-prompt">
                        {speed && word.pos ? "(" + word.pos.replace(/\.$/, "") + ".) " : ""}
                        {word[task.prompt]}
                        {!speed && task.prompt === "en" && word.pos
                          ? " (" + word.pos + ")"
                          : ""}
                        {!speed && clue}
                      </div>
                    )}
                    {typing ? (
                      <div className="typing">
                        <label htmlFor="answer">English</label>
                        <input
                          id="answer"
                          ref={input}
                          autoComplete="off"
                          spellCheck="false"
                          autoCapitalize="off"
                          className={
                            feedback ? (s.feedback.ok ? "right" : "wrong") : ""
                          }
                          disabled={feedback}
                          value={feedback ? (s.feedback.answer ?? "") : typed}
                          onChange={(e) => type(e.target.value)}
                        />
                        <div className="letters">
                          {letters.map((l) => (
                            <button
                              key={l}
                              disabled={feedback}
                              onClick={() => {
                                type(typed + l);
                                input.current?.focus();
                              }}
                            >
                              {l}
                            </button>
                          ))}
                          {word.en.includes(" ") && (
                            <button
                              disabled={feedback}
                              onClick={() => type(typed + " ")}
                            >
                              ␣
                            </button>
                          )}
                          <button
                            disabled={feedback}
                            onClick={() => {
                              setHint(Math.min(hint + 1, word.en.length));
                              input.current?.focus();
                            }}
                          >
                            Gợi ý
                          </button>
                          <button
                            disabled={feedback}
                            aria-label="Xóa một ký tự"
                            onClick={() => {
                              type(typed.slice(0, -1));
                              input.current?.focus();
                            }}
                          >
                            ⌫
                          </button>
                        </div>
                        {hint > 0 && (
                          <p className="hint">
                            {[...word.en]
                              .map((c, i) => (i < hint || c === " " ? c : "_"))
                              .join("")}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div
                        className={"options " + (listening ? "vertical" : "")}
                      >
                        {task.options.map((o, i) => (
                          <button
                            key={o.id}
                            disabled={!question}
                            onClick={() => answer(o.id)}
                            className={
                              feedback
                                ? o.id === word.id
                                  ? "right"
                                  : o.id === s.feedback.answer
                                    ? "wrong"
                                    : "muted"
                                : ""
                            }
                          >
                            <kbd>{i + 1}</kbd>
                            {o[task.field]}
                            {!speed && task.field === "en" && o.pos
                              ? " (" + o.pos + ")"
                              : ""}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {issue && !speed && (
                <p className="audio-issue">
                  {issue}{" "}
                  {listening && (
                    <button onClick={() => revealWord(true)}>Xem chữ</button>
                  )}
                </p>
              )}
            </div>
            {!speed && (
              <aside className="rail">
                <button
                  className={
                    nextEnabled || (typing && typed)
                      ? "next"
                      : feedback && s.feedback.ok
                        ? "yes"
                        : ""
                  }
                  disabled={feedback && s.feedback.ok}
                  onClick={() =>
                    nextEnabled
                      ? advance()
                      : typing && typed.trim()
                        ? answer(typed)
                        : answer(null)
                  }
                >
                  <strong>
                    {nextEnabled
                      ? "❯"
                      : feedback
                        ? s.feedback.ok
                          ? "✓"
                          : "×"
                        : typing && typed
                          ? "❯"
                          : "?"}
                  </strong>
                  {nextEnabled
                    ? "Next"
                    : feedback
                      ? s.feedback.ok
                        ? "Correct!"
                        : "Chưa đúng"
                      : typing && typed
                        ? "Check answer"
                        : "I don’t know"}
                </button>
                <span className="level-icon">
                  {word.level === 6 ? "🌼" : "🌱"}
                </span>
                <small>
                  R{s.round} · {word.level}/6
                </small>
              </aside>
            )}
          </div>
          {storageIssue && (
            <p role="alert">
              Trình duyệt chưa lưu được lượt hiện tại. Kết quả sẽ được gửi khi
              hoàn tất round.
            </p>
          )}
        </section>
      )}
    </main>
  );
}

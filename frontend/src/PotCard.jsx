import React, { useEffect, useRef, useState } from "react";
import Plant from "./Plant";
import { flowerStage } from "./flowers";
import { api } from "./api";

function Icon({ name }) {
  const paths = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/></>,
    trash: <><path d="M3 6h18M8 6V3h8v3M6 6l1 14h10l1-14M10 10v7m4-7v7"/></>,
    pencil: <><path d="m5 15 11-11 4 4L9 19l-5 1zM14 6l4 4"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh",
});
export function PotCard({ pot, index, href, now, edit }) {
  const stage = flowerStage(pot, now);
  const date = pot.nextWitherAt && new Date(pot.nextWitherAt);
  const due = date && dateFormat.format(date);
  const budding = stage === 4 || stage === 5;
  return <article className="pot-card">
    <a href={href} className="pot-link" aria-label={"Mở chậu " + pot.title}>
      <span className="pot-index">{index + 1}</span>
      <Plant level={stage}/>
      <div className="pot-status">
        {stage >= 6 ? <>
          <strong className={stage === 7 ? "wilted" : "bloomed"}>{stage === 7 ? "Hoa héo · Ôn ngay" : "✓ Đã nở"}</strong>
          {date && <small>{timeFormat.format(date)} {due}</small>}
          {stage === 6 && due === dateFormat.format(now) && <em>Phải tưới hôm nay</em>}
          {stage === 6 && due === dateFormat.format(now + 86400000) && <em>Phải tưới ngày mai</em>}
        </> : <>
          <progress aria-label={budding ? "Lượt ôn thắng" : "Số từ đã học"} max={budding ? 2 : pot.total || 1} value={budding ? pot.reviewWins || 0 : pot.bloomed}/>
          <strong>{budding ? (pot.reviewWins || 0) + " / 2 Siêu tốc" : pot.bloomed + " / " + pot.total + " từ"}</strong>
        </>}
      </div>
    </a>
    <div className="pot-card-title"><a href={href}>{pot.title}</a>
      <button className="pot-edit-title" aria-label={"Đổi tên " + pot.title} onClick={() => edit("title", pot)}><Icon name="pencil"/></button>
    </div>
    <div className="pot-tools">
      <button title="Sửa ngày héo" aria-label={"Sửa ngày héo của " + pot.title} onClick={() => edit("date", pot)}><Icon name="calendar"/></button>
      <button title="Xóa chậu" aria-label={"Xóa chậu " + pot.title} onClick={() => edit("delete", pot)}><Icon name="trash"/></button>
    </div>
  </article>;
}

export function GardenDialog({ action, item, scope = "pot", close, saved }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => { dialog.current.showModal(); }, []);
  const noun = scope === "course" ? "khóa học" : "chậu";
  const labels = { title: "Đổi tên " + noun, date: "Sửa ngày héo", delete: "Xóa " + noun, synonyms: "Từ đồng nghĩa" };
  const initial = action === "date" && item.nextWitherAt
    ? new Date(Date.parse(item.nextWitherAt) + 25200000).toISOString().slice(0, 16)
    : item[action] || "";
  const locked = action === "date" && flowerStage(item, Date.now()) < 6;
  async function submit(e) {
    e.preventDefault();
    if (busy || locked) return;
    const value = new FormData(e.currentTarget).get("value");
    setBusy(true);
    try {
      if (action === "synonyms") await api("/words/" + item.id + "/synonyms", { synonyms: value });
      else if (action === "date") await api("/pots/" + item.id + "/wither-date", { nextWitherAt: new Date(value + ":00+07:00").toISOString() });
      else await api((scope === "course" ? "/courses/" : "/pots/") + item.id + "/" + action, action === "title" ? { title: value } : {});
      saved();
    } catch (ex) { setError(ex.message); setBusy(false); }
  }
  return <dialog ref={dialog} className="garden-dialog" aria-labelledby="garden-action" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}>
      <h2 id="garden-action">{labels[action]}</h2>
      {action === "delete" ? <p>Xóa {noun} <b>{item.title}</b> cùng {scope === "course"
        ? item.pots.length + " chậu cây, toàn bộ từ vựng và tiến độ học"
        : item.total + " từ và tiến độ học của chậu"}?</p>
        : locked ? <p>Chậu {item.title} sẽ có lịch héo sau khi học hết từ và thắng hai lượt Speed Review.</p>
        : <label>{action === "date" ? "Ngày và giờ héo (giờ Việt Nam)" : action === "title" ? "Tên " + noun : item.en}
          <input autoFocus name="value" type={action === "date" ? "datetime-local" : "text"} defaultValue={initial} maxLength={action === "title" ? 120 : 1500} required={action !== "synonyms"}/>
        </label>}
      {error && <p role="alert">{error}</p>}
      <div className="actions"><button type="button" disabled={busy} onClick={close}>{locked ? "Đóng" : "Hủy"}</button>
      {!locked && <button className={action === "delete" ? "danger" : "primary"} disabled={busy}>{action === "delete" ? labels.delete : "Lưu"}</button>}</div>
    </form>
  </dialog>;
}

import { useState } from "react";
import { api, JSONH, fmt } from "./api.js";

const ORDER = [["check", "Clerk checklist"], ["transmit", "Transmit"], ["receive", "Receiving"], ["review", "EDMD review"], ["dlprep", "DL prep"], ["lawyer", "Lawyer"], ["service", "DL service"], ["emr", "EMR prep"], ["done", "Recorded"]];
const STAGE_ROLE = { check: "Clerk", transmit: "Clerk", receive: "EDMD", review: "EDMD", dlprep: "EDMD", lawyer: "Lawyer", service: "EDMD", emr: "EDMD" };
const ACTIONS = {
  check: [["yes", "Yes, transmit"], ["no", "No, return to AO", "no"]],
  transmit: [["next", "Transmit documents"], ["back", "Cancel, back to checklist", "no"]],
  receive: [["next", "Mark as received"]],
  review: [["yes", "Approve"], ["no", "No, remand to AO", "no"]],
  dlprep: [["next", "DL prepared"]],
  lawyer: [["yes", "Approve"], ["no", "No, remand to AO", "no"]],
  service: [["next", "DL served"]],
  emr: [["next", "EMR prepared, save records"]],
};
const UP = { check: ["AO", "Clerk"], dlprep: ["EDMD"], service: ["EDMD"] };
const VIOLS = ["Non-remittance of contributions", "Non-registration of employees", "Under-reporting of salary", "Non-submission of reports"];

function DocLine({ f, canFile, onRemove }) {
  return (
    <div className="doc">
      <a href={`/api/docs/${f.id}`} target="_blank" rel="noopener noreferrer">{f.filename}</a>{" "}
      <span className="mute">{fmt(f.size)}, {f.uploaded_by}</span>
      {canFile && <button className="no small" onClick={() => onRemove(f.id)}>Remove</button>}
    </div>
  );
}

export default function CaseDetail({ c, me, reqs, logs, docs, onChange, onDeleted }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ employer: "", violation: "", comp: "no" });
  const [notice, setNotice] = useState(null); // which requirement shows the "Only Clerk" message

  if (!c) {
    return (
      <section className="panel">
        <h2>Case detail</h2>
        <p className="empty">Select a case from the table.</p>
      </section>
    );
  }

  const list = c.er_type === "Single Proprietor" ? reqs.sp : reqs.a;
  const t = c.checked || [];
  const atCheck = c.stage === "check";
  const canTick = atCheck && me.role === "Clerk";
  const stageReqs = atCheck ? list : c.stage === "dlprep" ? reqs.dlprep : c.stage === "service" ? reqs.service : null;
  const canFile = !!stageReqs && UP[c.stage].includes(me.role);
  const canEdit = atCheck && me.role === "AO";
  const mine = STAGE_ROLE[c.stage] === me.role;
  const acts = ACTIONS[c.stage] || [];
  const idx = ORDER.findIndex((o) => o[0] === c.stage);
  const needsDoc = c.stage === "dlprep" ? (reqs.dlprep || [])[0] : c.stage === "service" ? (reqs.service || [])[0] : null;
  const hasNeeded = !needsDoc || docs.some((d) => d.requirement === needsDoc);

  async function send(url, opts) {
    const r = await api(url, opts);
    if (!r.ok) { alert((await r.json()).error); return false; }
    return true;
  }
  function warn(i) {
    setNotice(i);
    setTimeout(() => setNotice(null), 3000);
  }
  async function advance(action) {
    await send(`/api/cases/${c.id}/advance`, { method: "POST", headers: JSONH, body: JSON.stringify({ action }) });
    onChange();
  }
  async function toggle(i, on) {
    const next = on ? [...new Set([...t, i])] : t.filter((x) => x !== i);
    await send(`/api/cases/${c.id}/checks`, { method: "POST", headers: JSONH, body: JSON.stringify({ checked: next }) });
    onChange();
  }
  async function upload(file, name) {
    if (file.size > 10 * 1024 * 1024) { alert("File is too large (max 10 MB)"); return; }
    const url = `/api/cases/${c.id}/docs?requirement=${encodeURIComponent(name)}&filename=${encodeURIComponent(file.name)}`;
    await send(url, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
    onChange();
  }
  async function removeDoc(id) {
    await send(`/api/docs/${id}`, { method: "DELETE" });
    onChange();
  }
  function startEdit() {
    setForm({ employer: c.employer, violation: c.violation, comp: c.priority ? "yes" : "no" });
    setEditing(true);
  }
  async function save() {
    const ok = await send(`/api/cases/${c.id}`, { method: "PUT", headers: JSONH, body: JSON.stringify({ employer: form.employer, violation: form.violation, priority: form.comp === "yes" }) });
    if (ok) { setEditing(false); onChange(); }
  }
  async function del() {
    if (!window.confirm(`Delete ${c.case_no} (${c.employer})? Its files and history will be removed. This cannot be undone.`)) return;
    if (await send(`/api/cases/${c.id}`, { method: "DELETE" })) onDeleted();
  }

  if (canEdit && editing) {
    const vs = VIOLS.includes(c.violation) ? VIOLS : [...VIOLS, c.violation];
    return (
      <section className="panel">
        <h2>Edit {c.case_no}</h2>
        <label htmlFor="e-er">Employer name</label>
        <input id="e-er" value={form.employer} onChange={(e) => setForm({ ...form, employer: e.target.value })} />
        <label htmlFor="e-viol">Nature of violation</label>
        <select id="e-viol" value={form.violation} onChange={(e) => setForm({ ...form, violation: e.target.value })}>
          {vs.map((v) => <option key={v}>{v}</option>)}
        </select>
        <label htmlFor="e-comp">With complainant?</label>
        <select id="e-comp" value={form.comp} onChange={(e) => setForm({ ...form, comp: e.target.value })}>
          <option value="no">No</option>
          <option value="yes">Yes (priority)</option>
        </select>
        <button onClick={save}>Save changes</button>
        <button className="no" onClick={() => setEditing(false)}>Cancel</button>
        <p className="empty">The employer type can't be changed here, because it decides the requirement list. To change it, delete the case and create it again.</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>{c.case_no}: {c.employer}</h2>
      <span className="chip">{c.violation}</span>
      {canEdit && (
        <div>
          <button className="small" onClick={startEdit}>Edit case</button>
          <button className="no small" onClick={del}>Delete case</button>
        </div>
      )}
      <div className="steps">
        {ORDER.map(([k, label], i) => (
          <span key={k} className={c.stage === "done" || i < idx ? "done" : i === idx ? "cur" : ""}>{label}</span>
        ))}
      </div>

      {atCheck ? (
        <>
          <div className="check">
            <b>List of requirements</b>
            {list.map((name, i) => (
              <div className="req" key={name}>
                <label>
                  <input type="checkbox" checked={t.includes(i)} aria-disabled={!canTick} style={!canTick ? { cursor: "not-allowed" } : undefined} disabled={canTick && !t.includes(i) && !docs.some((x) => x.requirement === name)} onChange={(e) => toggle(i, e.target.checked)} onClick={(e) => { if (!canTick) { e.preventDefault(); warn(i); } }} />
                  {name}
                </label>
                {notice === i && <div className="doc" style={{ color: "var(--bad)" }} role="alert">Only Clerk can mark this as checked</div>}
                {canTick && !t.includes(i) && !docs.some((x) => x.requirement === name) && <div className="doc mute">No file attached yet. The AO or Clerk must attach one first.</div>}
                {docs.filter((d) => d.requirement === name).map((f) => <DocLine key={f.id} f={f} canFile={canFile} onRemove={removeDoc} />)}
                {canFile && (
                  <input key={docs.length} type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" aria-label={`Attach file for ${name}`}
                    onChange={(e) => e.target.files[0] && upload(e.target.files[0], name)} />
                )}
              </div>
            ))}
          </div>
          {me.role === "AO" && <p className="empty">Attach the documents here. The Clerk checks and ticks each requirement.</p>}
          <p>Checklist complete?</p>
        </>
      ) : (
        <div className="check">
          <b>Documents</b>
          {docs.length === 0 && <p className="empty">No documents attached.</p>}
          {docs.map((f) => (
            <div className="req" key={f.id}>
              <span className="mute">{f.requirement}</span>
              <DocLine f={f} canFile={canFile && !!stageReqs && stageReqs.includes(f.requirement)} onRemove={removeDoc} />
            </div>
          ))}
          {stageReqs && !docs.some((x) => x.requirement === stageReqs[0]) && (
            <div className="req">
              <b>{stageReqs[0]}</b>
              {canFile ? (
                <input key={docs.length} type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" aria-label={`Attach ${stageReqs[0].toLowerCase()}`}
                  onChange={(e) => e.target.files[0] && upload(e.target.files[0], stageReqs[0])} />
              ) : (
                <p className="empty">Waiting for the {STAGE_ROLE[c.stage]} to attach the {stageReqs[0].toLowerCase()}.</p>
              )}
            </div>
          )}
        </div>
      )}

      {acts.length > 0 && mine ? (
        acts.map(([k, label, cls]) => (
          <button key={k} className={cls || ""} disabled={(atCheck && k === "yes" && t.length < list.length) || !hasNeeded} onClick={() => advance(k)}>{label}</button>
        ))
      ) : acts.length > 0 ? (
        <p className="empty">Waiting for the {STAGE_ROLE[c.stage]}. You are logged in as {me.role}.</p>
      ) : (
        <p className="empty">This case has ended.</p>
      )}

      <h3 className="log-title">Activity log</h3>
      <ol className="log">{logs.map((l, i) => <li key={i}>{l.note}</li>)}</ol>
    </section>
  );
}
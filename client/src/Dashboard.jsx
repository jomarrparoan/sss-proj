import { useEffect, useRef, useState } from "react";
import { api, JSONH, LABEL } from "./api.js";
import CaseDetail from "./CaseDetail.jsx";

const VIOLS = ["Non-remittance of contributions", "Non-registration of employees", "Under-reporting of salary", "Non-submission of reports"];
const TYPES = ["Single Proprietor", "Corporation", "Association", "Cooperative", "Partnership"];
const ENDED = ["done", "returned", "remanded"];

export default function Dashboard({ me, focus }) {
  const [cases, setCases] = useState([]);
  const [sel, setSel] = useState(focus || null);
  const [logs, setLogs] = useState([]);
  const [docs, setDocs] = useState([]);
  const [reqs, setReqs] = useState({ sp: [], a: [] });
  const [q, setQ] = useState("");
  const [flt, setFlt] = useState("");
  const selRef = useRef(null);
  selRef.current = sel; // lets the timer below always see the current selection

  async function load(id = sel) {
    setCases(await (await api("/api/cases")).json());
    if (id) {
      setLogs(await (await api(`/api/cases/${id}/log`)).json());
      setDocs(await (await api(`/api/cases/${id}/docs`)).json());
    } else { setLogs([]); setDocs([]); }
  }
  function select(id) { setSel(id); load(id); }

  useEffect(() => {
    api("/api/requirements").then((r) => r.json()).then(setReqs);
    load(sel);
    // refresh every 3 seconds so changes made by other accounts show up
    const timer = setInterval(() => {
      if (!document.hidden) load(selRef.current).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const stats = [
    ["Total", cases.length],
    ["In progress", cases.filter((c) => !ENDED.includes(c.stage)).length],
    ["Priority", cases.filter((c) => c.priority).length],
    ["Completed", cases.filter((c) => c.stage === "done").length],
    ["Returned / remanded", cases.filter((c) => ["returned", "remanded"].includes(c.stage)).length],
    ["DL records (B)", cases.filter((c) => c.dl_record).length],
    ["EMR list (C)", cases.filter((c) => c.emr_list).length],
  ];

  const shown = cases.filter((c) =>
    (c.employer + " " + c.ao_name + " " + c.case_no).toLowerCase().includes(q.toLowerCase()) &&
    (!flt || (flt === "active" ? !ENDED.includes(c.stage) : flt === "done" ? c.stage === "done" : ["returned", "remanded"].includes(c.stage))));

  const current = cases.find((c) => c.id === sel);

  return (
    <>
      <div className="stats">
        {stats.map(([label, n]) => (
          <div className="stat" key={label}><b>{n}</b><span>{label}</span></div>
        ))}
      </div>

      <div className="grid2">
        {me.role === "AO" ? <Intake onCreated={select} /> : (
          <section className="panel">
            <h2>New case (AO intake)</h2>
            <p className="empty">Only an Account Officer can create cases. Log in as <b>AO</b> to add one.</p>
          </section>
        )}
        <CaseDetail key={sel} c={current} me={me} reqs={reqs} logs={logs} docs={docs}
          onChange={() => load()} onDeleted={() => { setSel(null); load(null); }} />
      </div>

      <section className="panel">
        <h2>Database / dashboard</h2>
        <div className="tools">
          <input type="search" placeholder="Search employer, AO, or case no." value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={flt} onChange={(e) => setFlt(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">In progress</option>
            <option value="done">Completed</option>
            <option value="end">Returned / remanded</option>
          </select>
          <a className="btn" href="/api/export/all">Export CSV</a>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th>Case</th><th>Employer</th><th>Type</th><th>AO</th><th>Stage</th><th>Records</th></tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan="6" className="empty">No cases match.</td></tr>}
              {shown.map((c) => (
                <tr key={c.id} className={sel === c.id ? "sel" : ""} onClick={() => select(c.id)}>
                  <td>{c.case_no}{c.priority && <> <span className="chip pri">Priority</span></>}</td>
                  <td>{c.employer}</td>
                  <td>{c.er_type}</td>
                  <td>{c.ao_name}</td>
                  <td><span className="chip">{LABEL[c.stage]}</span></td>
                  <td>{c.dl_record ? "DL " : ""}{c.emr_list ? "EMR" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Intake({ onCreated }) {
  const [er, setEr] = useState("");
  const [viol, setViol] = useState(VIOLS[0]);
  const [comp, setComp] = useState("no");
  const [type, setType] = useState(TYPES[0]);
  const [msg, setMsg] = useState("");

  async function create() {
    if (!er.trim()) { setMsg("Enter the employer name first."); return; }
    const r = await api("/api/cases", { method: "POST", headers: JSONH, body: JSON.stringify({ employer: er.trim(), violation: viol, priority: comp === "yes", er_type: type }) });
    const c = await r.json();
    if (!r.ok) { setMsg(c.error); return; }
    setEr(""); setMsg("Case created. Attach the needed documents.");
    onCreated(c.id);
  }

  return (
    <section className="panel">
      <h2>New case (AO intake)</h2>
      <label htmlFor="er">Employer name</label>
      <input id="er" value={er} onChange={(e) => setEr(e.target.value)} />
      <label htmlFor="viol">Nature of violation</label>
      <select id="viol" value={viol} onChange={(e) => setViol(e.target.value)}>{VIOLS.map((v) => <option key={v}>{v}</option>)}</select>
      <label htmlFor="comp">With complainant?</label>
      <select id="comp" value={comp} onChange={(e) => setComp(e.target.value)}>
        <option value="no">No</option>
        <option value="yes">Yes (priority)</option>
      </select>
      <label htmlFor="type">Type of employer (ER)</label>
      <select id="type" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      <button onClick={create}>Create case</button>
      <p>{msg}</p>
    </section>
  );
}
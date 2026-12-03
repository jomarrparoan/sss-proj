import { useEffect, useState } from "react";
import { api, fmt } from "./api.js";

function Files({ list }) {
  if (list.length === 0) return <span className="mute">No file attached</span>;
  return list.map((f) => (
    <div key={f.id}>
      <a href={`/api/docs/${f.id}`} target="_blank" rel="noopener noreferrer">{f.filename}</a>{" "}
      <span className="mute">{fmt(f.size)}</span>
    </div>
  ));
}

export default function Reports() {
  const [cases, setCases] = useState([]);
  const [docs, setDocs] = useState([]);
  const [reqs, setReqs] = useState({ dlprep: [], service: [] });

  useEffect(() => {
    const run = () =>
      Promise.all([api("/api/cases"), api("/api/docs"), api("/api/requirements")])
        .then(([a, b, c]) => Promise.all([a.json(), b.json(), c.json()]))
        .then(([cs, ds, rq]) => { setCases(cs); setDocs(ds); setReqs(rq); })
        .catch(() => {});
    run();
    // refresh every 3 seconds so changes made by other accounts show up
    const timer = setInterval(() => { if (!document.hidden) run(); }, 3000);
    return () => clearInterval(timer);
  }, []);

  const dlLabel = (reqs.dlprep || [])[0];
  const posLabel = (reqs.service || [])[0];
  const filesFor = (c, label) => docs.filter((d) => d.case_id === c.id && d.requirement === label);
  const dl = cases.filter((c) => c.dl_record);
  const emr = cases.filter((c) => c.emr_list);

  return (
    <>
      <section className="panel">
        <h2>DL Records (B)</h2>
        <div className="tools"><a className="btn" href="/api/export/dl">Export CSV</a></div>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Case</th><th>Employer</th><th>Type</th><th>Violation</th><th>AO</th><th>{dlLabel}</th><th>{posLabel}</th></tr>
            </thead>
            <tbody>
              {dl.length === 0 && <tr><td colSpan="7" className="empty">None yet.</td></tr>}
              {dl.map((c) => (
                <tr key={c.id} style={{ cursor: "default" }}>
                  <td>{c.case_no}</td><td>{c.employer}</td><td>{c.er_type}</td><td>{c.violation}</td><td>{c.ao_name}</td>
                  <td><Files list={filesFor(c, dlLabel)} /></td>
                  <td><Files list={filesFor(c, posLabel)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>EMR List (C)</h2>
        <div className="tools"><a className="btn" href="/api/export/emr">Export CSV</a></div>
        <div className="scroll">
          <table>
            <thead><tr><th>Case</th><th>Employer</th><th>Type</th><th>Violation</th><th>AO</th></tr></thead>
            <tbody>
              {emr.length === 0 && <tr><td colSpan="5" className="empty">None yet.</td></tr>}
              {emr.map((c) => (
                <tr key={c.id} style={{ cursor: "default" }}>
                  <td>{c.case_no}</td><td>{c.employer}</td><td>{c.er_type}</td><td>{c.violation}</td><td>{c.ao_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
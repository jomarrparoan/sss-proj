import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./Login.jsx";
import Dashboard from "./Dashboard.jsx";
import Reports from "./Reports.jsx";
import Tasks from "./Tasks.jsx";
import Icon from "./Icon.jsx";
import { buildTasks } from "./tasks.js";
import { initials, avatarColor } from "./profile.js";

const NAV = [["dashboard", "Dashboard"], ["tasks", "My tasks"], ["reports", "Reports"]];

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = checking, null = logged out
  const [page, setPage] = useState("dashboard"); // change to "tasks" to open My tasks first
  const [focus, setFocus] = useState(null);
  // the sidebar starts with icons only; the choice is remembered in this browser
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem("sidebarOpen") === "1"; } catch (e) { return false; }
  });
  const [cases, setCases] = useState([]);
  const [docs, setDocs] = useState([]);
  const [reqs, setReqs] = useState({ sp: [], a: [], dlprep: [], service: [] });

  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then(setMe).catch(() => setMe(null));
    const out = () => setMe(null);
    window.addEventListener("unauthorized", out);
    return () => window.removeEventListener("unauthorized", out);
  }, []);

  // keeps the task list and the badge up to date, every 3 seconds
  useEffect(() => {
    if (!me) return;
    const run = () =>
      Promise.all([api("/api/cases"), api("/api/docs"), api("/api/requirements")])
        .then(([a, b, c]) => Promise.all([a.json(), b.json(), c.json()]))
        .then(([cs, ds, rq]) => { setCases(cs); setDocs(ds); setReqs(rq); })
        .catch(() => {});
    run();
    const timer = setInterval(() => { if (!document.hidden) run(); }, 3000);
    return () => clearInterval(timer);
  }, [me]);

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    setMe(null);
    setPage("dashboard");
    setFocus(null);
  }

  function toggleSidebar() {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem("sidebarOpen", next ? "1" : "0"); } catch (e) {}
  }

  if (me === undefined) return null;
  if (!me) return <Login onLogin={setMe} />;

  const tasks = buildTasks(cases, docs, me, reqs);
  const go = (p) => (e) => { e.preventDefault(); setFocus(null); setPage(p); };

  return (
    <div className="shell">
      <div className={`side-slot${open ? "" : " collapsed"}`}>
      <aside className="sidebar">
        <div className="side-brand">
          <img className="brand-logo" src="/sss-logo.jpg" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <div>
            <small>SOCIAL SECURITY SYSTEM</small>
            <h1>Employer Case Tracker</h1>
          </div>
        </div>

        <nav className="side-nav">
          <button className="side-toggle" onClick={toggleSidebar} aria-expanded={open} aria-label={open ? "Collapse menu" : "Keep menu open"} title={open ? "Collapse menu" : "Keep menu open"}>
            <Icon name="menu" />
            <span>{open ? "Collapse menu" : "Menu"}</span>
          </button>
          {NAV.map(([key, label]) => (
            <a key={key} href={`#${key}`} title={label} className={page === key ? "active" : ""} onClick={go(key)}>
              <Icon name={key} />
              <span>{label}</span>
              {key === "tasks" && tasks.todo.length > 0 && <span className="badge">{tasks.todo.length}</span>}
            </a>
          ))}
        </nav>

        <div className="side-bottom">
          <div className="account" title={`${me.full_name}, ${me.role}`}>
            <div className="avatar" style={{ background: avatarColor(me.full_name) }}>{initials(me.full_name)}</div>
            <div>
              <b>{me.full_name}</b>
              <span>{me.role}</span>
            </div>
          </div>
          <button className="logout" onClick={logout} title="Log out">
            <Icon name="logout" />
            <span>Log out</span>
          </button>
        </div>
      </aside>
      </div>

      <div className="content">
        <main>
          <div className="page" key={page}>
            {page === "reports" ? <Reports />
              : page === "tasks" ? <Tasks tasks={tasks} onOpen={(id) => { setFocus(id); setPage("dashboard"); }} />
              : <Dashboard me={me} focus={focus} />}
          </div>
        </main>
        <footer className="footer">For demo only. © Jomarr Jonel Paroan</footer>
      </div>
    </div>
  );
}
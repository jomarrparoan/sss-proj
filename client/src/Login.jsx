import { useState } from "react";
import { JSONH } from "./api.js";

export default function Login({ onLogin }) {
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    const r = await fetch("/api/login", { method: "POST", headers: JSONH, body: JSON.stringify({ username: u.trim(), password: p }) });
    if (r.ok) onLogin(await r.json());
    else setMsg((await r.json()).error);
  }

  return (
    <>
      <header><div className="brand"><img className="brand-logo" src="/sss-logo.jpg" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} /><div><small>SOCIAL SECURITY SYSTEM</small><h1>Employer Case Tracker</h1></div></div></header>
      <main>
        <section className="panel login">
          <img className="logo" src="/logo.png" alt="Logo" />
          <h2>Log in</h2>
          <form onSubmit={submit}>
            <label htmlFor="u">Username</label>
            <input id="u" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" />
            <label htmlFor="p">Password</label>
            <input id="p" type={show ? "text" : "password"} value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" />
            <div className="check">
              <label htmlFor="show"><input id="show" type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
            </div>
            <button type="submit">Log in</button>
            <p className="empty">{msg}</p>
          </form>
          <p className="notice">Only authorized users/employees are allowed to login.</p>
        </section>
      </main>
      <footer className="footer">For demo only. © Jomarr Jonel Paroan</footer>
    </>
  );
}
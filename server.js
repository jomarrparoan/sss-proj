const express = require("express");
const { Pool } = require("pg");
const crypto = require("crypto");
const path = require("path");

const pool = new Pool({ user: "jomjom", password: "sss12345", host: "localhost", database: "sss_proj", port: 5432 });
const app = express();
app.use(express.static(path.join(__dirname, "public")));

const sessions = new Map();
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");
function auth(req, res, next) {
  const m = (req.headers.cookie || "").match(/sid=([a-f0-9]+)/);
  const u = m && sessions.get(m[1]);
  if (!u) return res.status(401).json({ error: "Please log in" });
  req.user = u;
  next();
}

// Requirements per employer type (edit these lists to match the real ones)
const REQS = {
  sp: ["Valid ID of owner", "DTI business registration", "Business permit"],
  a: ["SEC / CDA registration", "Articles of incorporation or bylaws", "Business permit", "ID of authorized officer"],
  dlprep: ["Demand letter"],      // attached by EDMD at DL preparation
  service: ["Proof of service"],  // attached by EDMD at DL service
};
const reqsFor = type => (type === "Single Proprietor" ? REQS.sp : REQS.a);

// Files that may be attached at each stage: who can attach them, and under which label
const UPLOAD = {
  check:   { roles: ["AO"], reqs: (c) => reqsFor(c.er_type) },
  dlprep:  { roles: ["EDMD"], reqs: () => REQS.dlprep },
  service: { roles: ["EDMD"], reqs: () => REQS.service },
};
// A file must be attached before these stages can move forward
const NEED = { dlprep: REQS.dlprep[0], service: REQS.service[0] };

// Allowed upload types
const MIME = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

// Who may act at each stage
const STAGE_ROLE = { check: "Clerk", transmit: "Clerk", receive: "EDMD", review: "EDMD", dlprep: "EDMD", lawyer: "Lawyer", service: "EDMD", emr: "EDMD" };
const FLOW = {
  check:    { yes: ["transmit", "Checklist complete"], no: ["returned", "Checklist incomplete, returned to AO"] },
  transmit: { next: ["receive", "Documents transmitted"], back: ["check", "Transmit cancelled, back to the checklist"] },
  receive:  { next: ["review", "Documents received"] },
  review:   { yes: ["dlprep", "EDMD approved"], no: ["remanded", "EDMD did not approve, remanded to AO"] },
  dlprep:   { next: ["lawyer", "DL prepared"] },
  lawyer:   { yes: ["service", "Lawyer approved"], no: ["remanded", "Lawyer did not approve, remanded to AO"] },
  service:  { next: ["emr", "DL served, added to DL records (B)"] },
  emr:      { next: ["done", "EMR prepared, added to EMR list (C)"] },
};

// File upload: the raw file is sent as the request body (before express.json)
app.post("/api/cases/:id/docs", auth, express.raw({ type: () => true, limit: "10mb" }), async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM cases WHERE id=$1", [req.params.id]);
  const c = rows[0];
  if (!c) return res.status(404).json({ error: "Case not found" });
  const rule = UPLOAD[c.stage];
  if (!rule) return res.status(400).json({ error: "Files can't be attached at this stage" });
  if (!rule.roles.includes(req.user.role)) return res.status(403).json({ error: `Only the ${rule.roles.join(" or ")} can attach files at this stage` });
  const requirement = String(req.query.requirement || "");
  if (!rule.reqs(c).includes(requirement)) return res.status(400).json({ error: "Unknown requirement" });
  const filename = String(req.query.filename || "file").slice(0, 150);
  const ext = path.extname(filename).toLowerCase();
  if (!MIME[ext]) return res.status(400).json({ error: "Allowed file types: PDF, PNG, JPG, DOC, DOCX" });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "The file is empty" });
  await pool.query(
    "INSERT INTO documents (case_id, requirement, filename, mime, size, uploaded_by, data) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [c.id, requirement, filename, MIME[ext], req.body.length, req.user.full_name, req.body]);
  await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [c.id, `Attached ${filename} for ${requirement} (${req.user.full_name})`]);
  res.status(201).json({ ok: true });
});

app.use(express.json());

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  const { rows } = await pool.query("SELECT * FROM users WHERE username=$1", [String(username || "").toLowerCase()]);
  const u = rows[0];
  if (!u || hash(String(password || ""), u.salt) !== u.pw_hash) return res.status(401).json({ error: "Wrong username or password" });
  const token = crypto.randomBytes(24).toString("hex");
  const me = { username: u.username, full_name: u.full_name, role: u.role };
  sessions.set(token, me);
  res.setHeader("Set-Cookie", `sid=${token}; HttpOnly; Path=/; SameSite=Lax`);
  res.json(me);
});
app.post("/api/logout", (req, res) => {
  const m = (req.headers.cookie || "").match(/sid=([a-f0-9]+)/);
  if (m) sessions.delete(m[1]);
  res.json({ ok: true });
});
app.get("/api/me", auth, (req, res) => res.json(req.user));
app.get("/api/requirements", auth, (req, res) => res.json(REQS));

app.get("/api/cases", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM cases ORDER BY priority DESC, created_at DESC");
  res.json(rows);
});
app.get("/api/cases/:id/log", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT note, logged_at FROM case_log WHERE case_id=$1 ORDER BY id", [req.params.id]);
  res.json(rows);
});
app.get("/api/cases/:id/docs", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT id, requirement, filename, size, uploaded_by, created_at FROM documents WHERE case_id=$1 ORDER BY id", [req.params.id]);
  res.json(rows);
});
// List of all attached files (used by the Reports page)
app.get("/api/docs", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT id, case_id, requirement, filename, size, uploaded_by FROM documents ORDER BY id");
  res.json(rows);
});
app.get("/api/docs/:id", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT filename, mime, data FROM documents WHERE id=$1", [req.params.id]);
  const d = rows[0];
  if (!d) return res.status(404).json({ error: "File not found" });
  const inline = d.mime === "application/pdf" || d.mime.startsWith("image/");
  res.setHeader("Content-Type", d.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.filename)}`);
  res.send(d.data);
});
app.delete("/api/docs/:id", auth, async (req, res) => {
  const { rows } = await pool.query("SELECT d.id, d.filename, d.requirement, c.id AS cid, c.stage, c.er_type FROM documents d JOIN cases c ON c.id = d.case_id WHERE d.id=$1", [req.params.id]);
  const d = rows[0];
  if (!d) return res.status(404).json({ error: "File not found" });
  const rule = UPLOAD[d.stage];
  if (!rule || !rule.reqs(d).includes(d.requirement)) return res.status(400).json({ error: "This file can no longer be removed" });
  if (!rule.roles.includes(req.user.role)) return res.status(403).json({ error: "You can't remove this file" });
  await pool.query("DELETE FROM documents WHERE id=$1", [d.id]);
  const left = await pool.query("SELECT 1 FROM documents WHERE case_id=$1 AND requirement=$2 LIMIT 1", [d.cid, d.requirement]);
  if (!left.rows.length) {
    const i = reqsFor(d.er_type).indexOf(d.requirement);
    if (i >= 0) await pool.query("UPDATE cases SET checked = array_remove(checked, $1::int) WHERE id=$2", [i, d.cid]);
  }
  await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [d.cid, `Removed ${d.filename} (${req.user.full_name})`]);
  res.json({ ok: true });
});

app.post("/api/cases", auth, async (req, res) => {
  if (req.user.role !== "AO") return res.status(403).json({ error: "Only an Account Officer can create cases" });
  const { employer, violation, priority, er_type } = req.body;
  if (!employer) return res.status(400).json({ error: "Employer name is required" });
  const { rows } = await pool.query(
    "INSERT INTO cases (ao_name, employer, violation, priority, er_type) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [req.user.full_name, employer, violation, !!priority, er_type]);
  await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [rows[0].id, "Case created by " + req.user.full_name]);
  res.status(201).json(rows[0]);
});

// Edit a case (AO only, checklist stage only)
app.put("/api/cases/:id", auth, async (req, res) => {
  if (req.user.role !== "AO") return res.status(403).json({ error: "Only an Account Officer can edit cases" });
  const { rows } = await pool.query("SELECT * FROM cases WHERE id=$1", [req.params.id]);
  const c = rows[0];
  if (!c) return res.status(404).json({ error: "Case not found" });
  if (c.stage !== "check") return res.status(400).json({ error: "Cases can only be edited during the checklist stage" });
  const employer = String(req.body.employer || "").trim();
  if (!employer) return res.status(400).json({ error: "Employer name is required" });
  const violation = String(req.body.violation || c.violation);
  const priority = !!req.body.priority;
  const changes = [];
  if (employer !== c.employer) changes.push(`employer "${c.employer}" to "${employer}"`);
  if (violation !== c.violation) changes.push(`violation "${c.violation}" to "${violation}"`);
  if (priority !== c.priority) changes.push(priority ? "priority tag added" : "priority tag removed");
  if (!changes.length) return res.json(c);
  const upd = await pool.query("UPDATE cases SET employer=$1, violation=$2, priority=$3 WHERE id=$4 RETURNING *", [employer, violation, priority, c.id]);
  await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [c.id, "Edited: " + changes.join("; ") + " (" + req.user.full_name + ")"]);
  res.json(upd.rows[0]);
});

// Delete a case (AO only, checklist stage only). A record of the deletion is kept.
app.delete("/api/cases/:id", auth, async (req, res) => {
  if (req.user.role !== "AO") return res.status(403).json({ error: "Only an Account Officer can delete cases" });
  const { rows } = await pool.query("SELECT * FROM cases WHERE id=$1", [req.params.id]);
  const c = rows[0];
  if (!c) return res.status(404).json({ error: "Case not found" });
  if (c.stage !== "check") return res.status(400).json({ error: "Cases can only be deleted during the checklist stage" });
  await pool.query("INSERT INTO deleted_cases (case_no, employer, deleted_by) VALUES ($1,$2,$3)", [c.case_no, c.employer, req.user.full_name]);
  await pool.query("DELETE FROM cases WHERE id=$1", [c.id]);
  res.json({ ok: true });
});

// Save the Clerk's ticks on the checklist
app.post("/api/cases/:id/checks", auth, async (req, res) => {
  if (req.user.role !== "Clerk") return res.status(403).json({ error: "Only the Clerk can tick requirements" });
  const { rows } = await pool.query("SELECT * FROM cases WHERE id=$1", [req.params.id]);
  const c = rows[0];
  if (!c) return res.status(404).json({ error: "Case not found" });
  if (c.stage !== "check") return res.status(400).json({ error: "The checklist is closed for this case" });
  const reqList = reqsFor(c.er_type);
  const n = reqList.length;
  const list = [...new Set((req.body.checked || []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < n))];
  const have = await pool.query("SELECT DISTINCT requirement FROM documents WHERE case_id=$1", [c.id]);
  const withFile = new Set(have.rows.map((r) => r.requirement));
  if (list.some((i) => !withFile.has(reqList[i]))) return res.status(400).json({ error: "Attach a file for that requirement before ticking it" });
  await pool.query("UPDATE cases SET checked=$1 WHERE id=$2", [list, c.id]);
  res.json({ checked: list });
});

app.post("/api/cases/:id/advance", auth, async (req, res) => {
  const { action } = req.body;
  const { rows } = await pool.query("SELECT * FROM cases WHERE id=$1", [req.params.id]);
  const c = rows[0];
  if (!c) return res.status(404).json({ error: "Case not found" });
  if (STAGE_ROLE[c.stage] !== req.user.role) return res.status(403).json({ error: `This step belongs to the ${STAGE_ROLE[c.stage]}, not the ${req.user.role}` });
  const step = FLOW[c.stage] && FLOW[c.stage][action];
  if (!step) return res.status(400).json({ error: `"${action}" is not valid at stage ${c.stage}` });
  if (c.stage === "check" && action === "yes" && (c.checked || []).length < reqsFor(c.er_type).length)
    return res.status(400).json({ error: "Tick every requirement first" });
  if (c.stage === "check" && action === "yes") {
    const have = await pool.query("SELECT DISTINCT requirement FROM documents WHERE case_id=$1", [c.id]);
    const withFile = new Set(have.rows.map((r) => r.requirement));
    if (reqsFor(c.er_type).some((r) => !withFile.has(r))) return res.status(400).json({ error: "Every requirement needs an attached file" });
  }
  if (NEED[c.stage]) {
    const has = await pool.query("SELECT 1 FROM documents WHERE case_id=$1 AND requirement=$2 LIMIT 1", [c.id, NEED[c.stage]]);
    if (!has.rows.length) return res.status(400).json({ error: `Attach the ${NEED[c.stage].toLowerCase()} first` });
  }
  const [stage, note] = step;
  const updated = await pool.query(
    `UPDATE cases SET stage=$1, dl_record = dl_record OR ($1='emr'), emr_list = emr_list OR ($1='done') WHERE id=$2 RETURNING *`, [stage, c.id]);
  await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [c.id, note + " (" + req.user.full_name + ")"]);
  // When a case ends, add a closing line to its activity log
  const END = { done: "Case is successfully done", returned: "This case has ended (returned to AO)", remanded: "This case has ended (remanded to AO)" };
  if (END[stage]) await pool.query("INSERT INTO case_log (case_id, note) VALUES ($1,$2)", [c.id, END[stage]]);
  res.json(updated.rows[0]);
});

app.get("/api/export/:which", auth, async (req, res) => {
  const where = { dl: "WHERE dl_record", emr: "WHERE emr_list", all: "" }[req.params.which];
  if (where === undefined) return res.status(404).json({ error: "Unknown export" });
  const { rows } = await pool.query(`SELECT * FROM cases ${where} ORDER BY id`);
  const cols = ["case_no", "employer", "er_type", "violation", "ao_name", "stage", "priority", "dl_record", "emr_list", "created_at"];
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const out = [cols.join(",")].concat(rows.map(r => cols.map(c => q(r[c])).join(","))).join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename=${req.params.which}-records.csv`);
  res.send(out);
});

app.use((err, req, res, next) => {
  res.status(err.status || 500).json({ error: err.type === "entity.too.large" ? "File is too large (max 10 MB)" : err.message });
});

(async () => {
  await pool.query(`CREATE TABLE IF NOT EXISTS cases (
    id SERIAL PRIMARY KEY,
    case_no TEXT GENERATED ALWAYS AS ('C-' || LPAD(id::text, 3, '0')) STORED,
    ao_name TEXT NOT NULL, employer TEXT NOT NULL, violation TEXT NOT NULL,
    priority BOOLEAN NOT NULL DEFAULT FALSE, er_type TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'check'
      CHECK (stage IN ('check','transmit','receive','review','dlprep','lawyer','service','emr','done','returned','remanded')),
    dl_record BOOLEAN NOT NULL DEFAULT FALSE, emr_list BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS case_log (
    id SERIAL PRIMARY KEY, case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    note TEXT NOT NULL, logged_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('AO','Clerk','EDMD','Lawyer')), salt TEXT NOT NULL, pw_hash TEXT NOT NULL)`);
  await pool.query("ALTER TABLE cases ADD COLUMN IF NOT EXISTS checked INT[] NOT NULL DEFAULT '{}'");
  await pool.query(`CREATE TABLE IF NOT EXISTS documents (
    id SERIAL PRIMARY KEY, case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    requirement TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, size INT NOT NULL,
    uploaded_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), data BYTEA NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS deleted_cases (
    id SERIAL PRIMARY KEY, case_no TEXT, employer TEXT, deleted_by TEXT, deleted_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const { rows } = await pool.query("SELECT 1 FROM users LIMIT 1");
  if (!rows.length) {
    for (const [u, n, r] of [["ao", "Jomarr Paroan", "AO"], ["clerk", "John Patrick", "Clerk"], ["edmd", "Janna Alejo", "EDMD"], ["lawyer", "Atty. Janna Pujeda", "Lawyer"]]) {
      const salt = crypto.randomBytes(8).toString("hex");
      await pool.query("INSERT INTO users (username, full_name, role, salt, pw_hash) VALUES ($1,$2,$3,$4,$5)", [u, n, r, salt, hash("sss123", salt)]);
    }
    console.log("Demo users created (password: sss123)");
  }
  app.listen(3002, () => console.log("Running at http://localhost:3002"));
})().catch(e => console.error("Startup error:", e.message));
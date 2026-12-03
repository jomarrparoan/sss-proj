function Card({ t, onOpen, note }) {
  const c = t.c;
  return (
    <div className={`task${c.priority ? " task-priority" : ""}${note ? " note" : ""}`}>
      <div>
        <b>{c.case_no}</b> · {c.employer}{c.priority && <> <span className="chip pri">Priority</span></>}
        <div className="what">{t.text}</div>
      </div>
      <button onClick={() => onOpen(c.id)}>Open</button>
    </div>
  );
}

export default function Tasks({ tasks, onOpen }) {
  return (
    <>
      <section className="panel">
        <h2>My tasks <span className="chip">{tasks.todo.length}</span></h2>
        {tasks.todo.length === 0 && <p className="empty">You're all caught up. Nothing is waiting for you right now.</p>}
        {tasks.todo.map((t) => <Card key={t.c.id + t.text} t={t} onOpen={onOpen} />)}
      </section>
      {tasks.notes.length > 0 && (
        <section className="panel">
          <h2>For your attention <span className="chip">{tasks.notes.length}</span></h2>
          {tasks.notes.map((t) => <Card key={t.c.id} t={t} onOpen={onOpen} note />)}
        </section>
      )}
    </>
  );
}
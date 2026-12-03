// Works out what is waiting for the logged-in person.
// A stage belongs to one role (the same rule the server enforces).
export const STAGE_ROLE = { check: "Clerk", transmit: "Clerk", receive: "EDMD", review: "EDMD", dlprep: "EDMD", lawyer: "Lawyer", service: "EDMD", emr: "EDMD" };

function stageText(stage, reqs) {
  const dl = ((reqs.dlprep || [])[0] || "demand letter").toLowerCase();
  const pos = ((reqs.service || [])[0] || "proof of service").toLowerCase();
  return {
    check: "Check the requirements and tick each one",
    transmit: "Transmit the documents to EDMD",
    receive: "Mark the documents as received",
    review: "Review the case, then approve or remand it",
    dlprep: `Prepare the ${dl} and attach it`,
    lawyer: `Review the ${dl}, then approve or remand it`,
    service: `Serve the ${dl} and attach the ${pos}`,
    emr: "Prepare the EMR and save the records",
  }[stage];
}

export function buildTasks(cases, docs, me, reqs) {
  const todo = [];
  const notes = [];
  for (const c of cases) {
    if (STAGE_ROLE[c.stage] === me.role) todo.push({ c, text: stageText(c.stage, reqs) });
    if (me.role === "AO" && c.ao_name === me.full_name) {
      if (c.stage === "check") {
        const list = (c.er_type === "Single Proprietor" ? reqs.sp : reqs.a) || [];
        const have = list.filter((n) => docs.some((d) => d.case_id === c.id && d.requirement === n)).length;
        if (list.length && have < list.length) todo.push({ c, text: `Attach the documents (${have} of ${list.length} requirements have a file)` });
      }
      if (c.stage === "returned" || c.stage === "remanded") notes.push({ c, text: `This case was ${c.stage} to you` });
    }
  }
  // priority cases first, then oldest first
  todo.sort((a, b) => (b.c.priority - a.c.priority) || (new Date(a.c.created_at) - new Date(b.c.created_at)));
  return { todo, notes };
}
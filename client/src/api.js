export const JSONH = { "Content-Type": "application/json" };

export const LABEL = {
  check: "Clerk checklist", transmit: "Transmit", receive: "Receiving", review: "EDMD review",
  dlprep: "DL prep", lawyer: "Lawyer", service: "DL service", emr: "EMR prep",
  done: "Recorded", returned: "Returned to AO", remanded: "Remanded to AO",
};

export const fmt = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB");

// fetch wrapper: if the server says "not logged in", tell the app to show the login page
export async function api(url, opts) {
  const r = await fetch(url, opts);
  if (r.status === 401) {
    window.dispatchEvent(new Event("unauthorized"));
    throw new Error("not logged in");
  }
  return r;
}

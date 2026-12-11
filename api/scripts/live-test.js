// live-test.js — proves live updates + tenant isolation without any UI.
// Run (API + worker must be running):  node scripts/live-test.js
// team-a submits a job; team-a must see its live events, team-b must see NOTHING.
const { io } = require("socket.io-client");

const API = "http://localhost:4100";
const seen = { "team-a": [], "team-b": [] };

function connect(workspace) {
  const s = io(API, { auth: { workspace } });
  s.on("job-event", (e) => {
    seen[workspace].push(e);
    console.log(`${workspace} <-`, e.type, e.status ?? e.message);
  });
  return s;
}

(async () => {
  const a = connect("team-a");
  const b = connect("team-b");
  const bad = io(API, { auth: { workspace: "hacker" } });
  bad.on("disconnect", () => console.log("hacker socket was disconnected (good)"));

  await new Promise((r) => setTimeout(r, 1000));
  const res = await fetch(`${API}/jobs`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-workspace": "team-a" },
    body: JSON.stringify({ circuit: "bell", shots: 1000 }),
  });
  console.log("POST /jobs ->", res.status);

  await new Promise((r) => setTimeout(r, 4000));
  const done = seen["team-a"].some((e) => e.status === "done");
  console.log(`\nteam-a events: ${seen["team-a"].length}, finished: ${done}`);
  console.log(`team-b events: ${seen["team-b"].length} (must be 0)`);
  console.log(done && seen["team-b"].length === 0 ? "PASS" : "FAIL");
  a.close(); b.close(); bad.close();
  process.exit(0);
})();

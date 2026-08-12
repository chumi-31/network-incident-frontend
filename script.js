/* ============================================================
   Network Outage and Incident Tracking System - Frontend Logic
   ============================================================ */

const API = "http://localhost:5000";

/* ---------- Helpers ---------- */
function $(s, root = document) { return root.querySelector(s); }
function $$(s, root = document) { return [...root.querySelectorAll(s)]; }

function setMsg(el, type, text) {
  if (!el) return;
  el.className = "msg " + type;
  el.textContent = text;
}

function getUser() {
  try { return JSON.parse(localStorage.getItem("nits_user") || "null"); }
  catch { return null; }
}
function setUser(u) { localStorage.setItem("nits_user", JSON.stringify(u)); }
function clearUser() { localStorage.removeItem("nits_user"); }

function requireRole(roleId) {
  const u = getUser();
  if (!u) { window.location.href = "login.html"; return null; }
  if (roleId && u.role_id !== roleId) {
    window.location.href = u.role_id === 2 ? "engineer-dashboard.html" : "user-dashboard.html";
    return null;
  }
  return u;
}

function fmtDate(d) {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function sevClass(s) { return "sev-" + String(s || "").toLowerCase(); }
function statusClass(s) {
  return "status-" + String(s || "open").toLowerCase().replace(/\s+/g, "-");
}

function initials(name = "") {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("") || "U";
}

/* ---------- Login ---------- */
async function handleLogin(e) {
  e.preventDefault();
  const form = e.target;
  const msg = $("#msg");
  const email = form.email.value.trim();
  const password = form.password.value;
  const role_id = parseInt(form.role.value, 10);

  if (!email || !password || !role_id) {
    setMsg(msg, "error", "Please fill in all fields.");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setMsg(msg, "error", "Please enter a valid email address.");
    return;
  }

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Signing in...";

  try {
    const res = await fetch(`${API}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, role_id })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Invalid credentials");

    const user = data.user || data;
    setUser({
      id: user.id || user.user_id,
      name: user.name || user.full_name || email.split("@")[0],
      email: user.email || email,
      role_id: user.role_id || role_id
    });

    setMsg(msg, "success", "Login successful. Redirecting...");
    setTimeout(() => {
      window.location.href = (user.role_id || role_id) === 1
        ? "user-dashboard.html"
        : "engineer-dashboard.html";
    }, 600);
  } catch (err) {
    setMsg(msg, "error", err.message || "Login failed. Check that the backend is running.");
    btn.disabled = false; btn.textContent = "Sign In";
  }
}

/* ---------- Signup ---------- */
async function handleSignup(e) {
  e.preventDefault();
  const form = e.target;
  const msg = $("#msg");
  const payload = {
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value,
    phone: form.phone.value.trim(),
    role_id: parseInt(form.role.value, 10)
  };

  if (!payload.name || !payload.email || !payload.password || !payload.phone || !payload.role_id) {
    setMsg(msg, "error", "Please fill in all fields.");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    setMsg(msg, "error", "Please enter a valid email address.");
    return;
  }
  if (payload.password.length < 6) {
    setMsg(msg, "error", "Password must be at least 6 characters.");
    return;
  }
  if (!/^[0-9+\-\s()]{7,15}$/.test(payload.phone)) {
    setMsg(msg, "error", "Please enter a valid phone number.");
    return;
  }

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Creating account...";

  try {
    const res = await fetch(`${API}/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Signup failed");

    setMsg(msg, "success", "Account created! Redirecting to login...");
    setTimeout(() => { window.location.href = "login.html"; }, 900);
  } catch (err) {
    setMsg(msg, "error", err.message || "Signup failed. Check that the backend is running.");
    btn.disabled = false; btn.textContent = "Create Account";
  }
}

/* ---------- Dashboard shell setup ---------- */
function setupShell(user) {
  const av = $("#avatar"); if (av) av.textContent = initials(user.name);
  const nm = $("#userName"); if (nm) nm.textContent = user.name;
  const em = $("#userEmail"); if (em) em.textContent = user.email;
  const wn = $("#welcomeName"); if (wn) wn.textContent = user.name.split(" ")[0];

  $$(".side-link[data-tab]").forEach(link => {
    link.addEventListener("click", () => activateTab(link.dataset.tab));
  });

  const logout = $("#logoutBtn");
  if (logout) logout.addEventListener("click", () => { clearUser(); window.location.href = "index.html"; });
}

function activateTab(tabId) {
  $$(".side-link[data-tab]").forEach(l => l.classList.toggle("active", l.dataset.tab === tabId));
  $$(".tab-pane").forEach(p => p.classList.toggle("active", p.id === tabId));
}

/* ---------- USER DASHBOARD ---------- */
async function initUserDashboard() {
  const user = requireRole(1);
  if (!user) return;
  setupShell(user);

  const addForm = $("#addIncidentForm");
  if (addForm) addForm.addEventListener("submit", (e) => handleAddIncident(e, user));

  await loadMyIncidents(user);
}

async function handleAddIncident(e, user) {
  e.preventDefault();
  const form = e.target;
  const msg = $("#addMsg");
  const payload = {
    title: form.title.value.trim(),
    description: form.description.value.trim(),
    severity: form.severity.value,
    reported_by: user.id
  };
  if (!payload.title || !payload.description || !payload.severity) {
    setMsg(msg, "error", "Please complete all fields.");
    return;
  }

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Submitting...";
  try {
    const res = await fetch(`${API}/add-incident`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Failed to submit");
    setMsg(msg, "success", "Incident reported successfully.");
    form.reset();
    await loadMyIncidents(user);
  } catch (err) {
    setMsg(msg, "error", err.message);
  } finally {
    btn.disabled = false; btn.textContent = "Report Incident";
  }
}

async function loadMyIncidents(user) {
  const list = $("#myIncidents");
  const history = $("#historyIncidents");
  if (!list && !history) return;

  try {
    const res = await fetch(`${API}/my-incidents/${user.id}`);
    const data = await res.json().catch(() => []);
    const incidents = Array.isArray(data) ? data : (data.incidents || []);
    renderStatsUser(incidents);

    const active = incidents.filter(i => String(i.status).toLowerCase() !== "resolved");
    const past   = incidents.filter(i => String(i.status).toLowerCase() === "resolved");

    renderIncidentCards(list, active, "No active incidents. Report one above.");
    renderIncidentTable(history, past, "No past incidents yet.");
  } catch (err) {
    if (list) list.innerHTML = `<div class="empty">Unable to reach the server.</div>`;
  }
}

function renderStatsUser(items) {
  const total = items.length;
  const open  = items.filter(i => /open|pending/i.test(i.status || "open")).length;
  const prog  = items.filter(i => /progress/i.test(i.status || "")).length;
  const done  = items.filter(i => /resolved/i.test(i.status || "")).length;
  setText("#stTotal", total);
  setText("#stOpen", open);
  setText("#stProgress", prog);
  setText("#stResolved", done);
}
function setText(sel, v){ const el=$(sel); if(el) el.textContent=v; }

function renderIncidentCards(root, items, emptyMsg) {
  if (!root) return;
  if (!items.length) {
    root.innerHTML = `<div class="empty">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="10"/></svg>
      <p>${emptyMsg}</p></div>`;
    return;
  }
  root.innerHTML = items.map(i => `
    <article class="incident-card">
      <div class="head">
        <h4>${escapeHtml(i.title)}</h4>
        <span class="badge ${sevClass(i.severity)}">${escapeHtml(i.severity || "—")}</span>
      </div>
      <p>${escapeHtml(i.description || "")}</p>
      <div class="meta">
        <span class="badge ${statusClass(i.status)}">${escapeHtml(i.status || "Open")}</span>
        <span>${fmtDate(i.created_at || i.createdAt)}</span>
      </div>
    </article>`).join("");
}

function renderIncidentTable(root, items, emptyMsg) {
  if (!root) return;
  if (!items.length) { root.innerHTML = `<div class="empty">${emptyMsg}</div>`; return; }
  root.innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Title</th><th>Description</th><th>Severity</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>${items.map(i => `
        <tr>
          <td><strong>${escapeHtml(i.title)}</strong></td>
          <td>${escapeHtml((i.description || "").slice(0,80))}${(i.description||"").length>80?"…":""}</td>
          <td><span class="badge ${sevClass(i.severity)}">${escapeHtml(i.severity || "—")}</span></td>
          <td><span class="badge ${statusClass(i.status)}">${escapeHtml(i.status || "—")}</span></td>
          <td>${fmtDate(i.created_at || i.createdAt)}</td>
        </tr>`).join("")}</tbody>
    </table></div>`;
}

/* ---------- ENGINEER DASHBOARD ---------- */
async function initEngineerDashboard() {
  const user = requireRole(2);
  if (!user) return;
  setupShell(user);
  await loadAssigned(user);
}

async function loadAssigned(user) {
  const assignedRoot = $("#assignedIncidents");
  const resolvedRoot = $("#resolvedIncidents");
  try {
    const res = await fetch(`${API}/assigned-incidents/${user.id}`);
    const data = await res.json().catch(() => []);
    const items = Array.isArray(data) ? data : (data.incidents || []);
    renderStatsEngineer(items);

    const active   = items.filter(i => String(i.status).toLowerCase() !== "resolved");
    const resolved = items.filter(i => String(i.status).toLowerCase() === "resolved");

    renderAssignedCards(assignedRoot, active, user);
    renderIncidentTable(resolvedRoot, resolved, "No resolved incidents yet.");
  } catch {
    if (assignedRoot) assignedRoot.innerHTML = `<div class="empty">Unable to reach the server.</div>`;
  }
}

function renderStatsEngineer(items){
  const total = items.length;
  const active = items.filter(i => String(i.status).toLowerCase() !== "resolved").length;
  const resolved = items.filter(i => String(i.status).toLowerCase() === "resolved").length;
  const high = items.filter(i => /high/i.test(i.severity)).length;
  setText("#stTotal", total);
  setText("#stActive", active);
  setText("#stResolved", resolved);
  setText("#stHigh", high);
}

function renderAssignedCards(root, items, user) {
  if (!root) return;
  if (!items.length) {
    root.innerHTML = `<div class="empty">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
      <p>All clear — no assigned incidents.</p></div>`;
    return;
  }
  root.innerHTML = items.map(i => `
    <article class="incident-card" data-id="${i.id}">
      <div class="head">
        <h4>${escapeHtml(i.title)}</h4>
        <span class="badge ${sevClass(i.severity)}">${escapeHtml(i.severity || "—")}</span>
      </div>
      <p>${escapeHtml(i.description || "")}</p>
      <div class="meta">
        <span class="badge ${statusClass(i.status)}">${escapeHtml(i.status || "Open")}</span>
        <button class="btn btn-success btn-sm" data-resolve="${i.id}">Resolve</button>
      </div>
    </article>`).join("");

  root.querySelectorAll("[data-resolve]").forEach(btn => {
    btn.addEventListener("click", () => resolveIncident(btn.dataset.resolve, user));
  });
}

async function resolveIncident(id, user) {
  if (!confirm("Mark this incident as resolved?")) return;
  try {
    const res = await fetch(`${API}/update-incident/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Resolved" })
    });
    if (!res.ok) throw new Error("Update failed");
    await loadAssigned(user);
  } catch (err) {
    alert("Could not update incident: " + err.message);
  }
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, m => ({
    "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"
  }[m]));
}

/* ---------- Auto wiring ---------- */
document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;
  if (page === "login")   $("#loginForm")?.addEventListener("submit", handleLogin);
  if (page === "signup")  $("#signupForm")?.addEventListener("submit", handleSignup);
  if (page === "user")    initUserDashboard();
  if (page === "engineer")initEngineerDashboard();
});
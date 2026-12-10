"use strict";
const KEY = "techstatus-v1";
const STATUSES = ["Diagnosing", "Waiting", "Ready for repair", "Completed"];
const REASONS = [
  "Awaiting parts",
  "Awaiting customer authorization",
  "Awaiting technical assistance",
  "Other",
];
const COLORS = ["#38bdf8", "#fbbf24", "#a78bfa", "#4ade80"];
const CHECKS = [
  ["qc", "Sent to QC"],
  ["partsReturn", "Parts/Core return"],
  ["mpi", "MPI completed"],
];
const TYPES = ["Warranty", "Customer pay", "Internal"];
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const options = (values, selected) =>
  values
    .map(
      (v) => `<option${v === selected ? " selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
function clearTechStatusData(storage) {
  storage.removeItem(KEY);
  return [];
}
function validHours(v) {
  return v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0);
}
function hoursTotal(lines) {
  return lines
    .reduce(
      (sum, l) => sum + (validHours(l.hours ?? "") ? Number(l.hours || 0) : 0),
      0,
    )
    .toFixed(2);
}
function counts(records) {
  return STATUSES.map((s) => records.filter((r) => r.status === s).length);
}
function transition(record, status, reason, now = new Date().toISOString()) {
  if (!STATUSES.includes(status)) throw Error("Invalid status");
  return {
    ...record,
    status,
    reason:
      status === "Waiting"
        ? REASONS.includes(reason)
          ? reason
          : REASONS[0]
        : "",
    updatedAt: now,
    completedAt:
      status === "Completed"
        ? record.status === "Completed"
          ? record.completedAt || now
          : now
        : null,
  };
}
function validate(record, records) {
  if (
    !record.ro.trim() ||
    !record.make.trim() ||
    !record.model.trim() ||
    !Number.isInteger(Number(record.year)) ||
    Number(record.year) < 1886 ||
    Number(record.year) > 2100
  )
    return "Enter a valid RO number, year, make and model.";
  if (
    records.some(
      (r) =>
        r.id !== record.id && r.ro.toLowerCase() === record.ro.toLowerCase(),
    )
  )
    return "This RO number already exists.";
  if (record.lines.some((l) => !l.number || !l.description))
    return "Enter a number and description for every repair line.";
  if (record.lines.some((l) => !validHours(l.hours ?? "")))
    return "Labor hours must be nonnegative numbers.";
  if (new Set(record.lines.map((l) => l.number)).size !== record.lines.length)
    return "Repair line numbers must be unique.";
  return "";
}
if (typeof module !== "undefined")
  module.exports = {
    counts,
    transition,
    validate,
    STATUSES,
    clearTechStatusData,
    validHours,
    hoursTotal,
  };
if (typeof document !== "undefined") {
  let records = [],
    page = "dashboard",
    filter = "All",
    search = "",
    editing = null,
    quickId = null,
    timer;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      records = JSON.parse(raw);
      if (!Array.isArray(records)) throw Error("Invalid data");
    }
  } catch (e) {
    $("storageError").textContent =
      "Stored data could not be loaded. Export or recover your browser data before making changes.";
    $("storageError").hidden = false;
    records = null;
  }
  function save(next, redraw = true) {
    if (!records) return false;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      records = next;
      if (redraw) render();
      return true;
    } catch (e) {
      $("storageError").textContent =
        "Unable to save. Changes were not applied; check browser storage.";
      $("storageError").hidden = false;
      return false;
    }
  }
  function notify(s) {
    $("toast").textContent = s;
    $("toast").hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => ($("toast").hidden = true), 2400);
  }
  function date(s) {
    return s ? new Date(s).toLocaleDateString() : "";
  }
  function cardDetails(r) {
    return `<section class="card-details"><h4>Repair lines &amp; labor hours</h4>${r.lines.map((l, i) => `<div class="labor-row"><div><strong>Line ${esc(l.number)} · ${esc(l.type)}</strong><p>${esc(l.description)}</p></div><label>Hours<input type="number" inputmode="decimal" min="0" step="any" data-hours="${i}" data-ro="${esc(r.id)}" aria-label="Labor hours for line ${esc(l.number)}" value="${esc(l.hours ?? "")}" placeholder="0.0"></label></div>`).join("") || "<small>No repair lines. Use Edit RO to add a line.</small>"}<p class="labor-total">Total labor: <strong data-total>${hoursTotal(r.lines)}</strong> hr</p><h4>Workshop checklist</h4><div class="checklist">${CHECKS.map(([key, label]) => `<label><input type="checkbox" data-check="${key}" data-ro="${esc(r.id)}" ${r[key] === true ? "checked" : ""}>${label}</label>`).join("")}</div></section>`;
  }
  function card(r) {
    return `<article class="card"><div class="row between"><h3>RO #${esc(r.ro)}</h3><small>${r.tag ? "TAG #" + esc(r.tag) : ""}</small></div><p>${esc(r.year)} ${esc(r.make)} ${esc(r.model)}</p><p class="status" style="color:${COLORS[STATUSES.indexOf(r.status)] || "#a5b4c8"}">● ${esc(r.status)}</p>${r.reason ? `<p class="muted">${esc(r.reason)}</p>` : ""}${r.notes ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.notes)}</p>` : ""}<small>${r.advisor ? "Advisor: " + esc(r.advisor) + " · " : ""}${r.lines.length} repair line(s) · ${r.completedAt ? "Completed " + date(r.completedAt) : "Received " + date(r.createdAt)}</small>${cardDetails(r)}<div class="row" style="margin-top:12px"><button data-edit="${esc(r.id)}">Edit RO</button><button data-status="${esc(r.id)}">Update status</button></div></article>`;
  }
  function render() {
    if (!records) return;
    document
      .querySelectorAll("[data-page]")
      .forEach((b) =>
        b.setAttribute(
          "aria-current",
          b.dataset.page === page ? "page" : "false",
        ),
      );
    const active = records.filter((r) => r.status !== "Completed");
    const c = counts(records);
    let html = "";
    if (page === "dashboard") {
      html = `<h2>Workload dashboard</h2><div class="card"><small>Active repair orders</small><span class="number accent">${active.length}</span><small>${c[2]} vehicle${c[2] === 1 ? "" : "s"} ready for repair</small></div><div class="grid">${STATUSES.map((s, i) => `<button class="card" style="text-align:left" data-filter="${s}"><small>${s}</small><span class="number" style="color:${COLORS[i]}">${c[i]}</span></button>`).join("")}</div><h2>Current workload</h2>${active.map(card).join("") || '<div class="card empty muted">No active repair orders. Add your first RO to get started.</div>'}<button class="primary full" data-add>+ New repair order</button>`;
    } else if (page === "log") {
      const list = records
        .filter(
          (r) =>
            (filter === "All" || r.status === filter) &&
            [r.ro, r.tag, r.year, r.make, r.model, r.advisor, r.notes]
              .join(" ")
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      html = `<h2>Repair order log</h2><div class="card stack"><label>Search<input id="search" value="${esc(search)}" placeholder="RO, tag, vehicle or advisor"></label><label>Status<select id="filter">${options(["All", ...STATUSES], filter)}</select></label></div>${list.map(card).join("") || '<div class="card empty muted">No matching repair orders.</div>'}<button class="primary full" data-add>+ New repair order</button>`;
    } else {
      html = `<h2>Settings</h2><div class="card stack"><h3>Local data</h3><p class="muted">Your repair orders are stored in this browser only. No account, cloud sync or TechLog integration.</p><button id="export">Export JSON backup</button><small>Clearing browser data can erase records. Export regularly. Do not include customer personal information.</small></div><div class="card stack"><h3>Reset data</h3><p class="muted">Permanently delete all active and completed repair orders stored in TechStatus on this device. Export a backup first if needed.</p><button class="danger" id="resetData" ${records.length === 0 ? "disabled" : ""}>Clear all data</button></div><div class="card"><h3>TechStatus V0.2.0</h3><p class="muted">Independent application · TechLog Suite</p></div>`;
    }
    $("view").innerHTML = html;
  }
  function bindStatus(form, label) {
    form.elements.status.innerHTML = options(STATUSES, STATUSES[0]);
    form.elements.reason.innerHTML = options(REASONS, REASONS[0]);
    const refresh = () =>
      (label.hidden = form.elements.status.value !== "Waiting");
    form.elements.status.addEventListener("change", refresh);
    return refresh;
  }
  const form = $("roForm"),
    sf = $("statusForm"),
    refresh = bindStatus(form, $("reasonLabel")),
    quickRefresh = bindStatus(sf, $("quickReason"));
  function addLine(l = {}) {
    const div = document.createElement("div");
    div.className = "line stack";
    div.innerHTML = `<div class="grid"><label>Line number<input data-number required value="${esc(l.number ?? $("lines").children.length + 1)}" maxlength="20"></label><label>Payment type<select data-type>${options(TYPES, l.type || TYPES[0])}</select></label></div><label>Description<input data-description required maxlength="500" value="${esc(l.description || "")}"></label><label>Labor hours<input type="number" inputmode="decimal" min="0" step="any" data-line-hours value="${esc(l.hours ?? "")}" placeholder="0.0"></label><button type="button" data-remove>Remove line</button>`;
    $("lines").append(div);
    div.querySelector("[data-remove]").onclick = () => div.remove();
  }
  function openEditor(id = null) {
    if (!records) return;
    editing = id;
    const r = records.find((x) => x.id === id);
    form.reset();
    $("lines").replaceChildren();
    $("formError").textContent = "";
    $("editorTitle").textContent = r ? "Edit repair order" : "New repair order";
    $("deleteRO").hidden = !r;
    for (const k of ["ro", "tag", "year", "make", "model", "advisor", "notes"])
      form.elements[k].value = r?.[k] ?? "";
    form.elements.status.value = r?.status || STATUSES[0];
    form.elements.reason.value = r?.reason || REASONS[0];
    r?.lines.forEach(addLine);
    refresh();
    $("editor").showModal();
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(form),
      old = records.find((r) => r.id === editing),
      now = new Date().toISOString();
    let r = {
      ...old,
      id: editing || uid(),
      createdAt: old?.createdAt || now,
      completedAt: old?.completedAt,
      status: old?.status,
      lines: [...$("lines").children].map((x) => ({
        number: x.querySelector("[data-number]").value.trim(),
        type: x.querySelector("[data-type]").value,
        description: x.querySelector("[data-description]").value.trim(),
        hours: x.querySelector("[data-line-hours]").value,
      })),
    };
    for (const k of ["ro", "tag", "year", "make", "model", "advisor", "notes"])
      r[k] = String(f.get(k) || "").trim();
    r = transition(r, f.get("status"), f.get("reason"), now);
    const error = validate(r, records);
    if (error) {
      $("formError").textContent = error;
      return;
    }
    if (
      save(old ? records.map((x) => (x.id === r.id ? r : x)) : [...records, r])
    ) {
      $("editor").close();
      notify("Repair order saved");
    }
  });
  $("deleteRO").onclick = () => {
    if (
      confirm("Permanently delete this repair order?") &&
      save(records.filter((r) => r.id !== editing))
    ) {
      $("editor").close();
      notify("Repair order deleted");
    }
  };
  $("closeEditor").onclick = () => $("editor").close();
  $("addLine").onclick = () => addLine();
  $("addNav").onclick = () => openEditor();
  $("cancelStatus").onclick = () => $("statusDialog").close();
  sf.addEventListener("submit", (e) => {
    e.preventDefault();
    const current = records?.find((r) => r.id === quickId);
    if (!current) {
      notify("Repair order not found");
      return;
    }
    const fields = new FormData(sf);
    const updated = transition(
      { ...current, notes: String(fields.get("notes") ?? "").trim() },
      fields.get("status"),
      fields.get("reason"),
    );
    if (save(records.map((r) => (r.id === current.id ? updated : r)))) {
      $("statusDialog").close();
      notify("Status and notes saved");
    }
  });
  document.querySelector("nav").addEventListener("click", (e) => {
    if (e.target.dataset.page) {
      page = e.target.dataset.page;
      filter = "All";
      search = "";
      render();
      window.scrollTo(0, 0);
    }
  });
  $("view").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-add")) openEditor();
    if (b.dataset.edit) openEditor(b.dataset.edit);
    if (b.dataset.filter) {
      page = "log";
      filter = b.dataset.filter;
      search = "";
      render();
    }
    if (b.dataset.status) {
      quickId = b.dataset.status;
      const r = records.find((x) => x.id === quickId);
      sf.elements.status.value = r.status;
      sf.elements.reason.value = r.reason || REASONS[0];
      sf.elements.notes.value = r.notes ?? "";
      quickRefresh();
      $("statusDialog").showModal();
    }
    if (b.id === "resetData") {
      if (!records.length) return;
      $("resetMessage").textContent =
        `This will permanently delete ${records.length} repair order(s), including completed orders, repair lines and notes.`;
      $("resetDialog").showModal();
    }
    if (b.id === "export") {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ version: 1, records }, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "techstatus-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  $("cancelReset").onclick = () => $("resetDialog").close();
  $("confirmReset").onclick = () => {
    try {
      records = clearTechStatusData(localStorage);
    } catch (e) {
      $("resetDialog").close();
      notify("Unable to clear data. No changes applied.");
      return;
    }
    filter = "All";
    search = "";
    editing = null;
    quickId = null;
    $("storageError").hidden = true;
    $("resetDialog").close();
    render();
    notify("All TechStatus data cleared");
  };
  $("view").addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-hours],[data-check]")) {
      const r = records?.find((r) => r.id === t.dataset.ro);
      if (!r) return;
      let next = { ...r, updatedAt: new Date().toISOString() };
      if (t.hasAttribute("data-hours")) {
        const i = Number(t.dataset.hours);
        if (!r.lines[i]) return;
        if (t.validity.badInput || !validHours(t.value)) {
          t.value = r.lines[i].hours ?? "";
          notify("Enter valid nonnegative labor hours");
          return;
        }
        next.lines = r.lines.map((l, j) =>
          i === j ? { ...l, hours: t.value } : l,
        );
      } else {
        if (!CHECKS.some(([key]) => key === t.dataset.check)) return;
        next[t.dataset.check] = t.checked;
      }
      if (
        save(
          records.map((x) => (x.id === r.id ? next : x)),
          false,
        )
      ) {
        t.closest("article").querySelector("[data-total]").textContent =
          hoursTotal(next.lines);
        notify("Saved");
      } else {
        if (t.hasAttribute("data-hours"))
          t.value = r.lines[Number(t.dataset.hours)].hours ?? "";
        else t.checked = r[t.dataset.check] === true;
      }
      return;
    }
    if (e.target.id === "filter") {
      filter = e.target.value;
      render();
    }
  });
  $("view").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-hours]")) {
      e.preventDefault();
      e.target.blur();
    }
  });
  $("view").addEventListener("input", (e) => {
    if (e.target.id === "search") {
      search = e.target.value;
      const pos = e.target.selectionStart;
      render();
      $("search").focus();
      $("search").setSelectionRange(pos, pos);
    }
  });
  render();
}

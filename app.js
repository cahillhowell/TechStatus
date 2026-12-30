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
  ["mpi", "Video MPI completed"],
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
    lines:status==="Completed"?record.lines.map(l=>({...l,done:true})):record.lines,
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
if (typeof document !== "undefined") (function init(){
  let records = [],
    page = "dashboard",
    filter = "All",
    search = "",
    editing = null,
    quickId = null,
    timer;
  const dbKey='techstatus-weeks-v1';
  function monday(now=new Date()){
    const d=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    return d.toISOString().slice(0,10);
  }
  function migrate(list){
    return [{start:monday(),state:'Active',records:list.map(r=>({...r,
      lines:r.lines.map(l=>({...l,done:r.status==='Completed',paid:false}))
    }))}];
  }
  let weeks,pos=0,stored;
  try {
    stored=localStorage.getItem(dbKey);
    weeks=stored===null?migrate(JSON.parse(localStorage.getItem(KEY)??'[]')):JSON.parse(stored);
    if(!Array.isArray(weeks)||weeks[0].state!=='Active'||weeks.some(w=>!Array.isArray(w.records)))throw Error();
    records=weeks[0].records;
    if(stored===null && records.length){
      stored=JSON.stringify(weeks);
      localStorage.setItem(dbKey,stored);
    }
  } catch {
    $('storageError').hidden=false;
    $('storageError').textContent='Unable to load TechStatus data. Check browser storage and reload. Your existing records have not been overwritten.';
    $('addNav').disabled=true;
    return;
  }
  const week=()=>weeks[pos], locked=()=>week().state==='Finalized';
  function persist(){
    try{
      if(localStorage.getItem(dbKey)!==stored)throw Error('Another tab changed TechStatus. Reload before editing.');
      const next=JSON.stringify(weeks);
      localStorage.setItem(dbKey,next);
      stored=next;
    }catch(error){
      $('storageError').hidden=false;
      $('storageError').textContent='Changes could not be saved. Check storage and reload. '+error.message;
      document.querySelectorAll('dialog[open]').forEach(d=>d.close());
      $('addNav').disabled=true;
      $('view').inert=true;
      window.scrollTo(0,0);
      throw error;
    }
  }
  function save(next,redraw=true){
    if(locked())return false;
    week().records=records=next;
    persist();if(redraw)render();return true;
  }
  function selectWeek(i,target=page){
    pos=i;records=week().records;page=target;filter='All';search='';unpaid=false;render();window.scrollTo(0,0)
  }
  const shift=(start,n)=>new Date(Date.parse(start)+86400000*n).toISOString().slice(0,10);
  const fmt=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const label=w=>w.name||fmt(w.start)+' – '+fmt(shift(w.start,6))+', '+shift(w.start,6).slice(0,4);
  const lines=w=>w.records.flatMap(r=>r.lines);
  const due=w=>lines(w).filter(l=>l.done&&!l.paid);
  function split(list){
    const past=[],next=[];
    for(const r of list){
      const done=r.lines.filter(l=>l.done),todo=r.lines.filter(l=>!l.done);
      if(done.length||r.status==='Completed')past.push({...r,lines:done,status:'Completed',completedAt:r.completedAt||new Date().toISOString(),split:!!todo.length});
      if(todo.length||r.status!=='Completed')next.push({...r,lines:todo,carried:true});
    }
    return {past,next};
  }
  function weekBar(){
    const w=week();
    return `<section class="card summary"><div class="bar"><strong style="color:${!pos?'#78ebbe':locked()?'#c4d6ed':'#ffd08a'}">${w.state}</strong>
    <button id="advance">${!pos?'Start new week':locked()?'Reopen payroll':'Finalize payroll'}</button></div>
    <select id="period" aria-label="Production week" style="margin-top:9px">${weeks.map((v,i)=>`<option value="${i}" ${pos===i?'selected':''}>${esc(label(v))} · ${v.state}</option>`).join('')}</select>
    ${pos?'<button id="current" class="full" style="margin-top:8px">Return to active week</button>':''}</section>`+
    (!pos&&page==='dashboard'?weeks.map((v,i)=>i&&v.state==='Pending payroll'?`<button class="card full" style="text-align:left;border-color:#ab8347" data-review="${i}"><span style="color:#ffd08a">${due(v).length?hoursTotal(due(v))+' hr unconfirmed · '+due(v).length+' line(s)':'Ready to finalize'}</span><br><small>${esc(label(v))} · Review payroll →</small></button>`:'').join(''):'')
  }
  function lineControl(r,l,i){
    return `<label class="task"><input type="checkbox" data-work="${records.indexOf(r)}-${i}" ${l.done?'checked':''} ${pos||r.status==='Completed'?'disabled':''}><span>${esc(l.number)} · ${esc(l.description)}</span><small>${esc(l.hours||'—')} hr</small></label>`
  }
  $('view').addEventListener('change',e=>{
    const t=e.target;
    if(t.id==='period')selectWeek(+t.value);
    if(t.dataset.work&&!pos){
      const [a,b]=t.dataset.work.split('-'),l=records[a].lines[b];
      l.done=t.checked;if(!l.done)l.paid=false;save(records)
    }
  });
  let action;
  function ask(title,body,button,fn){
    $('decisionTitle').textContent=title;$('decisionBody').innerHTML=body;$('agree').textContent=button;action=fn;$('decision').showModal()
  }
  $('agree').onclick=()=>{$('decision').close();action()};
  $('dismiss').onclick=()=>$('decision').close();
  $('view').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.review)selectWeek(+b.dataset.review,'hours');
    if(b.id==='current')selectWeek(0);
    if(b.id!=='advance')return;
    const w=week();
    if(!pos){
      const {past,next}=split(records), start=shift(w.start,7);
      ask('Start '+label({start})+'?',`<strong>${hoursTotal(lines({records:past}))} hr stay in ${label(w)}</strong><p>Completed lines stay available for payroll. Open ROs keep their status, notes and checklist.</p><h3>Carry forward · ${next.length} RO(s)</h3>${next.map(r=>'<p>RO #'+esc(r.ro)+' · '+(r.lines.map(l=>esc(l.number)+' '+esc(l.description)).join(', ')||'No unfinished lines')+'</p>').join('')||'No open orders.'}<small>The new week starts at zero completed hours.</small>`,'Start new week',()=>{
        w.records=past;w.state='Pending payroll';weeks.unshift({start,state:'Active',records:next});persist();selectWeek(0,'dashboard')
      })
    }else if(locked())ask('Reopen payroll?','Payment checks and corrections will be available again.','Reopen',()=>{w.state='Pending payroll';persist();render()});
    else if(due(w).length||lines(w).some(l=>!l.done)){selectWeek(pos,'hours');notify('Confirm every line before finalizing.')}
    else ask('Finalize payroll?',hoursTotal(lines(w))+' hr confirmed. This week will be read-only until reopened.','Finalize',()=>{w.state='Finalized';persist();render()})
  });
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
    return `<section class="card-details"><h4>Workshop checklist</h4><div class="checklist">${CHECKS.map(([key, label]) => `<label><input type="checkbox" data-check="${key}" data-ro="${esc(r.id)}" ${r[key] === true ? "checked" : ""}>${label}</label>`).join("")}</div></section>`;
  }
  function card(r) {
    return `<article class="card"><div class="row between"><h3>RO #${esc(r.ro)}</h3><small>${r.tag ? "TAG #" + esc(r.tag) : ""}</small></div><p>${esc(r.year)} ${esc(r.make)} ${esc(r.model)}</p><p class="status" style="color:${COLORS[STATUSES.indexOf(r.status)] || "#a5b4c8"}">● ${esc(r.status)}</p>${r.reason ? `<p class="muted">${esc(r.reason)}</p>` : ""}${r.notes ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.notes)}</p>` : ""}<small>${r.advisor ? "Advisor: " + esc(r.advisor) + " · " : ""}${r.lines.length} repair line${r.lines.length === 1 ? "" : "s"} · ${r.completedAt ? "Completed " + date(r.completedAt) : "Received " + date(r.createdAt)}</small>${cardDetails(r)}<h4>Completed work ${r.carried?'· Carried forward':r.split?'· Partial RO':''}</h4>${r.lines.map((l,i)=>lineControl(r,l,i)).join('')}<div class="row" style="margin-top:12px"><button data-edit="${esc(r.id)}">Edit RO</button><button data-status="${esc(r.id)}">Update status</button></div></article>`;
  }
  let sortBy='ro', direction=1, unpaid=false, byType=false;
  const cmp=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
  function unpack(data){
    const seen=new Set();
    if(data?.version!==1||!Array.isArray(data.records)||!data.records.length)throw Error();
    for(const r of data.records){
      if(typeof r.ro!=='string'||!r.ro.trim()||seen.has(r.ro.trim().toLowerCase())||!Array.isArray(r.lines))throw Error();
      seen.add(r.ro.trim().toLowerCase());
      for(const k of ['year','make','model','notes','tag','advisor','reason'])r[k]=String(r[k]??'');
      const nums=new Set();
      for(const l of r.lines){
        if(typeof l.number!=='string'||!l.number.trim()||nums.has(l.number)||!TYPES.includes(l.type)||typeof l.description!=='string'||(l.hours!=null&&(!['number','string'].includes(typeof l.hours)||!validHours(l.hours))))throw Error();
        nums.add(l.number);
      }
    }
    if(!data.records.some(r=>r.lines.length))throw Error();
    return data.records;
  }
  function hoursView(){
    const rows=records.flatMap(r=>r.lines.map((l,i)=>({r,i,l,ro:r.ro,line:l.number,type:l.type,desc:l.description,h:l.hours==null||l.hours===''?null:Number(l.hours),paid:l.paid===true})));
    const completed=rows.filter(x=>x.l.done);
    const sum=list=>list.reduce((n,x)=>n+(x.h??0),0).toFixed(2);
    const pending=completed.filter(x=>!x.paid), missing=rows.filter(x=>x.h===null).length;
    const sorted=(unpaid?pending:rows).slice().sort((a,b)=>{
      if(sortBy==='h'&&(a.h===null)!==(b.h===null))return a.h===null?1:-1;
      const diff=['h','paid'].includes(sortBy)?a[sortBy]-b[sortBy]:cmp.compare(a[sortBy],b[sortBy]);
      return direction*diff||cmp.compare(a.ro,b.ro)||cmp.compare(a.line,b.line);
    });
    const cols={ro:'RO #',line:'Line',type:'Pay type',h:'Hours',paid:'Paid'};
    const table=list=>`<div class="ledger">${Object.entries(cols).map(([k,label])=>`<button class="th" data-sort="${k}" aria-label="Sort by ${label}">${label}${k===sortBy?(direction===1?' ↑':' ↓'):''}</button>`).join('')}
      ${list.map(x=>`<div class="entry ${x.paid?'done':''}">
      <${locked()?'div':'button data-edit="'+esc(x.r.id)+'" data-line="'+x.i+'"'} class="detail">
      <b>${esc(x.ro)}</b><span>${esc(x.line)}</span><span>${esc(x.type)}</span><b>${x.h===null?'—':x.h.toFixed(2)}</b>
      <small>${x.l.done?"✓ Completed":"○ Unfinished"} · ${esc(x.desc)}</small></${locked()?'div':'button'}>
      <input type="checkbox" data-mark="${rows.indexOf(x)}" aria-label="Paid RO ${esc(x.ro)} line ${esc(x.line)}" ${x.paid?'checked':''} ${locked()||!x.l.done||x.h===null?'disabled':''}></div>`).join('')}</div>`;
    window.reviewKeys=rows.map(x=>x.l);
    return `<div class="bar"><h2>Labor hours</h2><button id="importBtn">Import report</button><input hidden type="file" id="reportFile" accept=".json,application/json"></div>
    <section class="card summary">
    <strong>${completed.length} completed · ${rows.length-completed.length} unfinished</strong>
    <div class="metrics">${[['Completed',sum(completed)],['Paid',sum(rows.filter(x=>x.paid))],['Unchecked',sum(pending)]].map(([label,v])=>`<div><small>${label}</small><strong>${v} <small>hr</small></strong></div>`).join('')}</div>
    <progress max="${completed.length||1}" value="${completed.length-pending.length}"></progress>
    <small>${completed.length-pending.length} of ${completed.length} completed lines confirmed${missing?' · '+missing+' missing hours (excluded from totals)':''}</small></section>
    <section class="card summary category-summary" aria-label="Completed hours by pay type">
    <strong>Hours by pay type</strong>
    <div class="category-metrics">${['Warranty','Internal','Customer pay'].map(t=>`<div><small>${t==='Customer pay'?'Customer Pay':t}</small><strong>${sum(completed.filter(x=>x.type===t))} <small>hr</small></strong></div>`).join('')}</div>
    <small>Completed hours</small></section>
    <div class="bar"><button id="group" aria-pressed="${byType}">Group by pay type</button><button id="remaining" aria-pressed="${unpaid}">Unchecked only</button></div>
    ${!sorted.length?'<p class="card">'+(rows.length?'No completed lines awaiting payment.':'No repair lines.')+'</p>':byType?TYPES.map(t=>{const part=sorted.filter(x=>x.type===t);return part.length?`<h3 class="bar">${t}<span>${sum(part)} hr</span></h3>${table(part)}`:''}).join(''):table(sorted)}
    <small>Tap a heading to sort. Import a TechStatus JSON backup to review it separately. Only completed lines count toward production and can be marked paid.</small>`;
  }
  $('view').addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.id==='importBtn')return $('reportFile').click();
    if(b.dataset.sort){direction=sortBy===b.dataset.sort?-direction:1;sortBy=b.dataset.sort}
    else if(b.id==='group')byType=!byType;
    else if(b.id==='remaining')unpaid=!unpaid;
    else return;
    render();
  });
  $('view').addEventListener('change',async e=>{
    const t=e.target;
    if(t.dataset.mark!==undefined){
      const l=window.reviewKeys[t.dataset.mark];
      if(!locked()&&l?.done){l.paid=t.checked;save(records)}
    }
    if(t.id==='reportFile'&&t.files.length){
      const f=t.files[0];
      try{
        const data=unpack(JSON.parse(await f.text()));
        const copy=data.map(r=>({...r,id:uid(),updatedAt:new Date().toISOString(),createdAt:r.createdAt||new Date().toISOString(),status:'Completed',lines:r.lines.filter(l=>l.done!==false).map(l=>({...l,done:true,paid:l.paid===true&&l.hours!=null&&l.hours!==''}))})).filter(r=>r.lines.length);
        if(!copy.length)throw Error();
        t.value='';
        ask('Import for payroll?',esc(f.name)+' · '+hoursTotal(lines({records:copy}))+' hr. A separate pending week will include completed lines only. Older backups without completion flags count all lines as completed.','Import report',()=>{weeks.push({name:f.name,state:'Pending payroll',records:copy});persist();selectWeek(weeks.length-1,'hours')})
      }catch{notify('Choose a valid TechStatus JSON backup with repair lines.');t.value=''}
    }
  });
  function mpiSummary(list) {
    const total=list.length;
    const done=list.filter(r=>r.mpi===true).length;
    const pct=total ? Number((100*done/total).toFixed(1))+'%' : '—';
    return `<div class="bar"><div><strong>Video MPI completion</strong>
      <small style="display:block;margin-top:5px">${total?done+' of '+total+' ROs · Active and completed':'No repair orders yet'}</small></div>
      <span style="font-size:1.8rem;font-weight:700;color:#78ebbe">${pct}</span></div>
      <progress aria-label="Video MPI completion" style="margin:12px 0 0" value="${done}" max="${total||1}"></progress>`;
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
      html = `<h2>Workload dashboard</h2><div class="card"><small>Active repair orders</small><span class="number accent">${active.length}</span><small>${c[2]} vehicle${c[2] === 1 ? "" : "s"} ready for repair</small><div id="mpiSummary" aria-live="polite" style="border-top:1px solid var(--border);padding-top:14px;margin-top:14px">${mpiSummary(records)}</div></div><div class="grid">${STATUSES.map((s, i) => `<button class="card" style="text-align:left" data-filter="${s}"><small>${s}</small><span class="number" style="color:${COLORS[i]}">${c[i]}</span></button>`).join("")}</div><h2>Current workload</h2>${active.map(card).join("") || '<div class="card empty muted">No active repair orders.</div>'}<button class="primary full" data-add>+ New repair order</button>`;
    } else if (page === "hours") {
      html = hoursView();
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
      html=`<h2>Settings</h2><section class="card stack"><h3>Selected week</h3><button id="export">Export JSON backup</button><small>Import from Hours. Weeks are saved in this browser only. Export each week before clearing data. Imports are for payroll review only.</small><button class="danger" id="resetData">Clear all TechStatus weeks</button></section>`;
    }
    $("view").innerHTML=weekBar()+html;
    $("addNav").disabled=!!pos;
    if(pos)$("view").querySelectorAll('[data-add],[data-status]').forEach(el=>el.hidden=true);
    if(locked())$("view").querySelectorAll('[data-check],[data-edit]').forEach(el=>el.disabled=true);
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
    const used=new Set([...$("lines").querySelectorAll("[data-number]")].map(el=>el.value));
    let nextNumber=1;
    while(used.has(String(nextNumber)))nextNumber++;
    div.innerHTML = `<div class="grid"><label>Line number<input data-number required value="${esc(l.number ?? nextNumber)}" maxlength="20"></label><label>Payment type<select data-type>${options(TYPES, l.type || TYPES[0])}</select></label></div><label>Description<input data-description required maxlength="500" value="${esc(l.description || "")}"></label><label>Labor hours<input type="number" inputmode="decimal" min="0" step="any" data-line-hours value="${esc(l.hours ?? "")}" placeholder="0.0"></label><button type="button" data-remove>Remove line</button>`;
    div.insertAdjacentHTML('beforeend','<label class="task"><input type="checkbox" data-finished>Completed</label>');
    div.querySelector('[data-finished]').checked=!!pos||!!l.done;
    div.querySelector('[data-finished]').disabled=!!pos;
    div.querySelector("[data-finished]").onchange=e=>{
      if(!e.target.checked && form.elements.status.value==="Completed"){
        form.elements.status.value="Ready for repair";refresh();
      }
    };
    $("lines").append(div);
    div.querySelector("[data-remove]").onclick = () => div.remove();
  }
  function openEditor(id = null) {
    if (!records) return;
    if(locked()||(pos&&!id))return; editing = id;form.elements.status.disabled=!!pos;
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
    $("editor").scrollTop=0;
    refresh();
    $("editor").showModal();$("editor").scrollTop=0;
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
        done:x.querySelector("[data-finished]").checked,number: x.querySelector("[data-number]").value.trim(),
        type: x.querySelector("[data-type]").value,
        description: x.querySelector("[data-description]").value.trim(),
        hours: x.querySelector("[data-line-hours]").value,
      })),
    };
    for (const k of ["ro", "tag", "year", "make", "model", "advisor", "notes"])
      r[k] = String(f.get(k) || "").trim();
    for(const line of r.lines)line.paid=!!old?.lines.some(l=>l.paid&&l.number===line.number&&l.type===line.type&&l.description===line.description&&Number(l.hours)===Number(line.hours)&&line.hours!==''&&(line.done||pos||f.get("status")==="Completed"));
    if(!pos && f.get("status")==="Completed" && r.lines.some(l=>!l.done) &&
       !confirm("Completing this RO will mark every repair line finished. Continue?"))return;
    r = transition(r,pos?"Completed":f.get("status"),f.get("reason"),now);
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
  $("addLine").onclick = () => {
    addLine();
    if(!pos && form.elements.status.value==="Completed"){
      form.elements.status.value="Ready for repair";refresh();
    }
    $("lines").lastElementChild.querySelector("[data-description]").focus();
  };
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
    if(fields.get("status")==="Completed" && current.lines.some(l=>!l.done) &&
       !confirm("Completing this RO will mark every repair line finished. Continue?"))return;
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
    if (b.dataset.edit) {
      openEditor(b.dataset.edit);
      if (b.hasAttribute("data-line")) {
        const line = $("lines").children[Number(b.dataset.line)];
        line.querySelector("[data-line-hours]").focus();
        line.scrollIntoView({ block: "center" });
      }
    }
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
      $("resetMessage").textContent="Clear every TechStatus week, including finalized reports?";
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
        "techstatus-backup-" + (week().start||"review") + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  $("cancelReset").onclick = () => $("resetDialog").close();
  $("confirmReset").onclick = () => {
    try {
      weeks=migrate([]);pos=0;save([],false);localStorage.removeItem(KEY);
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
    notify("TechStatus cleared");
  };
  $("view").addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-check]")) {
      const key = t.dataset.check;
      const r = records?.find((r) => r.id === t.dataset.ro);
      if (!r || !CHECKS.some(([name]) => name === key)) return;
      const next = { ...r, updatedAt: new Date().toISOString(), [key]: t.checked };
      if (save(records.map((x) => x === r ? next : x), false)) {
        if(key==="mpi" && $("mpiSummary")) $("mpiSummary").innerHTML=mpiSummary(records);
        notify("Saved");
      }
      else t.checked = r[key] === true;
      return;
    }
    if (e.target.id === "filter") {
      filter = e.target.value;
      render();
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
})();

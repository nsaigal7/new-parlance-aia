// ─── SUPABASE CONFIG ─────────────────────────────────────────────────────────
// Requires: kubectl port-forward -n supabase svc/supabase-supabase-rest 3333:3000
const SUPABASE_URL = 'http://127.0.0.1:3333';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc4Njk2MzM1LCJleHAiOjIwOTQwNTYzMzV9.14No0XusxqNXuyx9h9CIjIHJK767rkCv7t3__7P11Ic';

// ─── DATA (populated by loadData) ────────────────────────────────────────────
let dataSources = [];
let views = { all: [], custom: [], ds: [] };
let viewRecords = [];
let namePages = [];
let clusters = [];
let programs = [];
let dirFields = [];

async function loadData() {
  const headers = {
    'apikey': SUPABASE_KEY,
    'Authorization': 'Bearer ' + SUPABASE_KEY,
    'Accept': 'application/json',
  };

  async function get(table, params = '') {
    const r = await fetch(`${SUPABASE_URL}/${table}?${params}`, { headers });
    if (!r.ok) throw new Error(`${table}: HTTP ${r.status} — ${await r.text()}`);
    return r.json();
  }

  const [dsRaw, viewsRaw, recordsRaw, pagesRaw, clustersRaw, cnpRaw, progsRaw, fieldsRaw, sourcesRaw] = await Promise.all([
    get('data_sources', 'order=name'),
    get('views', 'order=view_group,name'),
    get('view_records', 'order=last_name'),
    get('name_pages', 'order=name'),
    get('clusters', 'order=name'),
    get('cluster_name_pages', 'order=cluster_id,published,name_page_name'),
    get('automation_programs', 'order=id'),
    get('directory_fields', 'order=name'),
    get('directory_field_sources', 'order=field_name'),
  ]);

  dataSources = dsRaw;

  views = { all: [], custom: [], ds: [] };
  viewsRaw.forEach(v => {
    const g = v.view_group === 'all' ? 'all' : v.view_group === 'custom' ? 'custom' : 'ds';
    views[g].push({ name: v.name, type: v.type });
  });

  viewRecords = recordsRaw.map(r => ({
    first: r.first_name, last: r.last_name,
    phone: r.phone, city: r.city, dept: r.department, id: r.record_id, active: r.active,
  }));

  namePages = pagesRaw.map(p => ({
    id: p.id, name: p.name, type: p.page_type,
    view: p.associated_view, lang: p.dialog_language,
    voice: p.voice, recognition: p.recognition, routing: p.routing,
  }));

  clusters = clustersRaw.map(c => {
    const pages = cnpRaw.filter(r => r.cluster_id === c.id);
    return {
      name: c.name,
      published: pages.filter(p => p.published).map(p => p.name_page_name),
      unpublished: pages.filter(p => !p.published).map(p => p.name_page_name),
    };
  });

  programs = progsRaw.map(p => ({
    id: p.id, name: p.name, status: p.status,
    trigger: p.trigger_schedule, lastRun: p.last_run,
    lastResult: p.last_result, nextRun: p.next_run, enabled: p.enabled,
  }));

  const usedInMap = {};
  sourcesRaw.forEach(s => {
    if (!usedInMap[s.field_name]) usedInMap[s.field_name] = [];
    usedInMap[s.field_name].push(s.data_source_name);
  });
  dirFields = fieldsRaw.map(f => ({
    name: f.name, type: f.field_type, ro: f.read_only,
    allowAccess: f.allow_access, disambiguation: f.disambiguation,
    usedIn: usedInMap[f.name] || [],
  }));
}

// ─── STATE ───────────────────────────────────────────────────────────────────
let currentTab = 'data-sources';
let selectedItem = {};

function switchTab(tab) {
  currentTab = tab;
  selectedItem = {};
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + tab)?.classList.add('active');
  render();
}

function selectItem(tab, idx) {
  selectedItem[tab] = idx;
  render();
}

// ─── RENDER ──────────────────────────────────────────────────────────────────
function render() {
  const main = document.getElementById('main-content');
  main.innerHTML = '';

  if (currentTab === 'data-sources') renderDataSources(main);
  else if (currentTab === 'views') renderViews(main);
  else if (currentTab === 'name-pages') renderNamePages(main);
  else if (currentTab === 'clusters') renderClusters(main);
  else if (currentTab === 'automation') renderAutomation(main);
  else if (currentTab === 'dir-fields') renderDirFields(main);
}

// ─── DATA SOURCES ────────────────────────────────────────────────────────────
function renderDataSources(main) {
  const sel = selectedItem['data-sources'] ?? null;

  const left = el('div','left');
  left.innerHTML = `
    <div class="left-hdr"><span>Data Sources</span><button class="btn-add" onclick="alert('Add Data Source')">+ Add</button></div>
    <div class="left-list">
      ${dataSources.map((ds,i)=>`
        <div class="list-item ${sel===i?'selected':''}" onclick="selectItem('data-sources',${i})">
          <div class="list-item-row">
            <span class="list-item-name">${ds.name}</span>
            <span class="badge b-imported">web</span>
          </div>
          <span class="list-item-sub">${ds.entities.toLocaleString()} entities</span>
        </div>`).join('')}
    </div>`;
  main.appendChild(left);

  const right = el('div','right');
  if (sel === null) {
    right.innerHTML = emptyState('Select a data source to view its settings');
  } else {
    const ds = dataSources[sel];
    right.innerHTML = `
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-default" onclick="alert('Clone')">Clone</button>
          <button class="btn btn-default" onclick="alert('Save')">Save</button>
          <button class="btn btn-ghost" onclick="alert('Undo')">Undo</button>
          <button class="btn btn-default" onclick="alert('Export CSV')">Export CSV</button>
          <button class="btn btn-default" onclick="alert('Convert to Local')">Convert to Local</button>
          <button class="btn btn-primary" onclick="alert('Import')">Import</button>
          <div class="btn-spacer"></div>
          <button class="btn btn-danger" onclick="alert('Delete')">Delete</button>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>${ds.name}</h3><span class="badge b-imported">Web Imported · ${ds.entities.toLocaleString()} entities</span></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg"><label>Data Source Name</label><input type="text" value="${ds.name}"/></div>
            <div class="fg"><label>Source ID</label><input type="text" value="${ds.id}" readonly style="background:#f9fafb"/></div>
            <div class="fg full"><label>Description</label><textarea placeholder="Add a description…"></textarea></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Deleted Records Handling</h3></div>
        <div class="card-body">
          <div class="radio-group">
            <label class="radio-opt"><input type="radio" name="del-${sel}" value="perm"/> Delete the records permanently</label>
            <label class="radio-opt"><input type="radio" name="del-${sel}" value="keep" checked/> Mark the records as deleted but keep them for a period of time</label>
          </div>
          <div style="margin-top:12px;display:flex;align-items:center;gap:8px;font-size:12px;color:#374151">
            Keep records marked deleted for at least <input type="text" value="90" style="width:50px;border:1px solid #d1d5db;border-radius:4px;padding:4px 8px;font-size:12px;text-align:center"/> days
          </div>
          <div style="margin-top:8px;display:flex;align-items:center;gap:8px;font-size:12px;color:#374151">
            Publish deleted records with phone replaced by <input type="text" value="gone" style="width:70px;border:1px solid #d1d5db;border-radius:4px;padding:4px 8px;font-size:12px"/>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Automation Safety Checks</h3></div>
        <div class="card-body" style="font-size:12px;color:#374151;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          Stop automation if more than
          <input type="text" value="0" style="width:50px;border:1px solid #d1d5db;border-radius:4px;padding:4px 8px;font-size:12px;text-align:center"/>
          records or
          <input type="text" value="0" style="width:50px;border:1px solid #d1d5db;border-radius:4px;padding:4px 8px;font-size:12px;text-align:center"/>
          % of records are dropped or changed during import
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Permissions</h3></div>
        <div class="card-body" style="padding:0">
          <table class="perm-table">
            <thead><tr><th>User</th><th>Read Only</th><th>Edit</th></tr></thead>
            <tbody>
              <tr><td style="color:#2d5be3">nalinsaigal</td><td><input type="radio" name="perm-nalin" value="ro"/></td><td><input type="radio" name="perm-nalin" value="edit" checked/></td></tr>
              <tr><td style="color:#2d5be3">(All Parlance Employees)</td><td><input type="radio" name="perm-all" value="ro"/></td><td><input type="radio" name="perm-all" value="edit" checked/></td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Data Source Fields</h3></div>
        <div class="card-body">
          <p style="font-size:12px;color:#9ca3af">Field mapping configuration for this data source.</p>
        </div>
      </div>`;
  }
  main.appendChild(right);
}

// ─── VIEWS ───────────────────────────────────────────────────────────────────
function renderViews(main) {
  const sel = selectedItem['views'] ?? null;
  const allViewItems = [
    {label:'All Names',group:'Views',type:'view'},
    {label:'Doctor Custom View',group:'Custom Views',type:'custom'},
    ...dataSources.map(d=>({label:d.name,group:'Data Source Views',type:'ds',imported:true})),
  ];

  const left = el('div','left');
  let lastGroup = '';
  let listHTML = '';
  allViewItems.forEach((v,i)=>{
    if(v.group !== lastGroup){listHTML+=`<div class="list-group-label">${v.group}</div>`;lastGroup=v.group;}
    listHTML+=`<div class="list-item ${sel===i?'selected':''}" onclick="selectItem('views',${i})">
      <div class="list-item-row">
        <span class="list-item-name">${v.label}</span>
        ${v.imported?'<span class="badge b-imported" style="font-size:9px">imported</span>':''}
      </div>
    </div>`;
  });
  left.innerHTML=`<div class="left-hdr"><span>Views</span><button class="btn-add" onclick="alert('Add View')">+ Add</button></div><div class="left-list">${listHTML}</div>`;
  main.appendChild(left);

  const right = el('div','right');
  if(sel===null){
    right.innerHTML=emptyState('Select a view to browse its records');
  } else {
    const v = allViewItems[sel];
    right.innerHTML=`
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-ghost" onclick="alert('Edit View')">Edit View</button>
          <button class="btn btn-default" onclick="alert('Add Names')">Add Names to…</button>
          <button class="btn btn-default" onclick="alert('Expand Alt Names')">Expand Alt Names</button>
          <button class="btn btn-default" onclick="alert('Print')">Print</button>
          <button class="btn btn-default" onclick="alert('Export')">Export to Spreadsheet</button>
        </div>
      </div>
      <div class="card" style="overflow:hidden">
        <div class="grid-toolbar">
          <span class="grid-count">346,574 names in view <span style="color:#c1c7d0">· showing 1–10</span></span>
          <div class="grid-search" style="max-width:260px">
            <input type="text" placeholder="Search names…"/>
          </div>
          <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#6b7280">
            <label><input type="radio" name="srchmode" checked style="accent-color:#2d5be3"/> Names only</label>
            <label><input type="radio" name="srchmode" style="accent-color:#2d5be3"/> All fields</label>
          </div>
        </div>
        <div style="overflow-x:auto">
          <table class="data-tbl">
            <thead><tr>
              <th></th><th>First Name</th><th>Last Name</th><th>Alt First</th><th>Phone</th><th>Mobile</th><th>Email</th><th>ID</th><th>Title</th><th>City</th><th>Department</th>
            </tr></thead>
            <tbody>
              ${viewRecords.map(r=>`<tr class="${r.active?'':'row-inactive'}">
                <td class="data-actions"><a href="#">edit</a><a href="#">view</a></td>
                <td><strong>${r.first}</strong></td>
                <td>${r.last}</td>
                <td>—</td>
                <td>${r.phone||'—'}</td>
                <td>—</td><td>—</td>
                <td class="mono">${r.id||'—'}</td>
                <td>—</td>
                <td>${r.city||'—'}</td>
                <td>${r.dept||'—'}</td>
              </tr>${!r.active?`<tr class="row-inactive"><td colspan="11" style="padding:1px 10px 5px 36px;font-size:10px;color:#f59e0b">⚠ Inactive</td></tr>`:''}
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span>Page 1 of 34,658</span>
          <div class="pag-btns">
            <button class="pag-btn">← Prev</button>
            <button class="pag-btn active">1</button>
            <button class="pag-btn">2</button>
            <button class="pag-btn">3</button>
            <span style="font-size:12px;color:#9ca3af;padding:0 4px">…</span>
            <button class="pag-btn">Next →</button>
            <button class="pag-btn btn-default" onclick="alert('Go to page')" style="margin-left:8px">Go to page…</button>
          </div>
        </div>
      </div>`;
  }
  main.appendChild(right);
}

// ─── NAME PAGES ──────────────────────────────────────────────────────────────
function renderNamePages(main) {
  const sel = selectedItem['name-pages'] ?? null;

  const left = el('div','left');
  left.innerHTML=`
    <div class="left-hdr"><span>Name Pages</span><button class="btn-add" onclick="alert('Add Name Page')">+ Add</button></div>
    <div class="left-list">
      ${namePages.map((p,i)=>`
        <div class="list-item ${sel===i?'selected':''}" onclick="selectItem('name-pages',${i})">
          <div class="list-item-row">
            <span class="list-item-name">${p.name}</span>
            <span class="list-item-sub" style="font-size:10px;color:#c1c7d0">ID:${p.id}</span>
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${p.recognition?'<span class="badge b-success" style="font-size:9px">recognition</span>':''}
            ${p.routing?'<span class="badge b-ready" style="font-size:9px">routing</span>':''}
          </div>
        </div>`).join('')}
    </div>`;
  main.appendChild(left);

  const right = el('div','right');
  if(sel===null){
    right.innerHTML=emptyState('Select a name page to view its configuration');
  } else {
    const p = namePages[sel];
    const hasWarn = p.name==='aaaaa';
    right.innerHTML=`
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-default" onclick="alert('Clone')">Clone</button>
          <button class="btn btn-default" onclick="alert('Save')">Save</button>
          <button class="btn btn-ghost" onclick="alert('Undo')">Undo</button>
          <div class="btn-spacer"></div>
          <button class="btn btn-danger" onclick="alert('Delete')">Delete</button>
        </div>
      </div>
      ${hasWarn?`<div class="warn">⚠ The associated view contains data source(s) with 'Records used for routing' unchecked, resulting in unpublishable records: '<strong>Nalin DS</strong>'</div>`:''}
      <div class="card">
        <div class="card-hdr"><h3>${p.name}</h3><span style="font-size:11px;color:#9ca3af">Page ID: ${p.id}</span></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg"><label>Name Page</label><input type="text" value="${p.name}"/></div>
            <div class="fg"><label>Page Type</label><select><option>Normal</option><option>Extension</option><option>Voicemail</option></select></div>
            <div class="fg full"><label>Description</label><textarea placeholder="Add a description…"></textarea></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Recognition Settings</h3></div>
        <div class="card-body">
          <div class="toggles-row" style="margin-bottom:12px">
            <label class="toggle-row"><div class="toggle"><input type="checkbox" ${p.recognition?'checked':''}/><div class="tslider"></div></div>Used for Recognition</label>
            <label class="toggle-row"><div class="toggle"><input type="checkbox" checked/><div class="tslider"></div></div>Add default natural language grammars</label>
            <label class="toggle-row"><div class="toggle"><input type="checkbox"/><div class="tslider"></div></div>Read transfer extensions</label>
            <label class="toggle-row"><div class="toggle"><input type="checkbox"/><div class="tslider"></div></div>Transfers only to pagers</label>
            <label class="toggle-row"><div class="toggle"><input type="checkbox"/><div class="tslider"></div></div>Departments included</label>
            <label class="toggle-row"><div class="toggle"><input type="checkbox"/><div class="tslider"></div></div>Whisper last request to Operator</label>
          </div>
          <div class="form-grid cols3">
            <div class="fg"><label>Dialog Language</label><select><option>American English</option><option>British English</option><option>Spanish</option></select></div>
            <div class="fg"><label>Accent Expected</label><select><option>American English</option><option>British English</option></select></div>
            <div class="fg"><label>Voice</label><select><option>Sabrina (AmEn)</option><option>Tom (AmEn)</option></select></div>
            <div class="fg"><label>Associated View</label><select>${[...views.all,...views.custom,...views.ds].map(v=>`<option ${v.name===p.view?'selected':''}>${v.name}</option>`).join('')}</select></div>
            <div class="fg" style="justify-content:flex-end;padding-top:18px">
              <label class="toggle-row"><div class="toggle"><input type="checkbox" ${p.routing?'checked':''}/><div class="tslider"></div></div>Used For Routing</label>
            </div>
          </div>
        </div>
      </div>`;
  }
  main.appendChild(right);
}

// ─── CLUSTERS ────────────────────────────────────────────────────────────────
function renderClusters(main) {
  const sel = selectedItem['clusters'] ?? null;

  const left = el('div','left');
  left.innerHTML=`
    <div class="left-hdr"><span>Clusters</span></div>
    <div class="left-list">
      ${clusters.map((c,i)=>`
        <div class="list-item ${sel===i?'selected':''}" onclick="selectItem('clusters',${i})">
          <div class="list-item-row">
            <span class="list-item-name">${c.name}</span>
            <span class="badge b-success" style="font-size:9px">${c.published.length} published</span>
          </div>
          <span class="list-item-sub">${c.unpublished.length + c.published.length} name pages total</span>
        </div>`).join('')}
    </div>`;
  main.appendChild(left);

  const right = el('div','right');
  if(sel===null){
    right.innerHTML=emptyState('Select a cluster to configure it');
  } else {
    const c = clusters[sel];
    right.innerHTML=`
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-primary" onclick="alert('Save')">Save</button>
          <button class="btn btn-default" onclick="alert('Refresh')">Refresh</button>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Configure Cluster — ${c.name}</h3></div>
        <div class="card-body">
          <div class="form-grid" style="margin-bottom:16px">
            <div class="fg"><label>Manager Name</label><input type="text" placeholder="Enter manager name…"/></div>
            <div class="fg" style="justify-content:flex-end;padding-top:18px">
              <label class="toggle-row"><div class="toggle"><input type="checkbox" checked/><div class="tslider"></div></div>Sort Name Pages Alphabetically</label>
            </div>
          </div>
          <div class="fg" style="margin-bottom:12px">
            <label>Publish which Name Pages?</label>
            <div class="radio-group" style="margin-top:6px">
              <label class="radio-opt"><input type="radio" name="publish-which" value="all"/> All Name Pages</label>
              <label class="radio-opt"><input type="radio" name="publish-which" value="these" checked/> These Name Pages:</label>
            </div>
          </div>
          <div class="dual-list">
            <div class="dual-list-box">
              <label>Unpublished</label>
              <select multiple size="8">${c.unpublished.map(n=>`<option>${n}</option>`).join('')}</select>
            </div>
            <div class="dual-list-actions">
              <button title="Move selected right" onclick="alert('Move right')">›</button>
              <button title="Move all right" onclick="alert('Move all right')">»</button>
              <button title="Move all left" onclick="alert('Move all left')">«</button>
              <button title="Move selected left" onclick="alert('Move left')">‹</button>
            </div>
            <div class="dual-list-box">
              <label>Published</label>
              <select multiple size="8">${c.published.map(n=>`<option>${n}</option>`).join('')}</select>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Additional Configuration</h3></div>
        <div class="card-body">
          <div class="section-links">
            <button class="section-btn" onclick="alert('Fields to Publish')">📋 Fields to Publish <span style="color:#9ca3af">›</span></button>
            <button class="section-btn" onclick="alert('Publish Jobs')">🚀 Publish Jobs <span style="color:#9ca3af">›</span></button>
          </div>
        </div>
      </div>`;
  }
  main.appendChild(right);
}

// ─── WEB AUTOMATION PROGRAMS ─────────────────────────────────────────────────
function renderAutomation(main) {
  const sel = selectedItem['automation'] ?? null;

  const left = el('div','left');
  left.innerHTML=`
    <div class="left-hdr"><span>Automation Programs</span><button class="btn-add" onclick="alert('Add Program')">+ Add</button></div>
    <div class="left-list">
      ${programs.map((p,i)=>`
        <div class="list-item ${sel===i?'selected':''}" onclick="selectItem('automation',${i})">
          <div class="list-item-row">
            <span class="list-item-name" style="font-size:11px">${p.name}</span>
            <span class="badge ${p.status==='ready'?'b-ready':'b-disabled'}">${p.status}</span>
          </div>
          <div class="list-item-row">
            <span class="list-item-sub">#${p.id}</span>
            <span class="badge ${p.lastResult==='success'?'b-success':p.lastResult==='error'?'b-error':'b-disabled'}" style="font-size:9px">${p.lastResult==='never'?'never run':p.lastResult}</span>
          </div>
        </div>`).join('')}
    </div>`;
  main.appendChild(left);

  const right = el('div','right');
  if(sel===null){
    right.innerHTML=emptyState('Select an automation program to view its details');
  } else {
    const p = programs[sel];
    right.innerHTML=`
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-primary" onclick="if(confirm('Run \\'${p.name}\\' now?'))alert('Running…')">▶ Run Now</button>
          <button class="btn btn-default" onclick="alert('Save')">Save</button>
          <button class="btn btn-ghost" onclick="alert('Undo')">Undo</button>
          <button class="btn btn-ghost" onclick="alert('Cancel')">Cancel</button>
          <div class="btn-spacer"></div>
          <button class="btn btn-danger" onclick="if(confirm('Delete \\'${p.name}\\'? This cannot be undone.'))alert('Deleted')">Delete</button>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>General</h3><span class="badge ${p.status==='ready'?'b-ready':'b-disabled'}">${p.status}</span></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg"><label>Program Name</label><input type="text" value="${p.name}"/></div>
            <div class="fg"><label>Program ID</label><input type="text" value="${p.id}" readonly style="background:#f9fafb"/></div>
            <div class="fg full"><label>Description</label><textarea placeholder="Describe what this program does…"></textarea></div>
            <div class="fg full">
              <div class="toggles-row">
                <label class="toggle-row"><div class="toggle"><input type="checkbox" ${p.enabled?'checked':''}/><div class="tslider"></div></div>Enabled</label>
                <label class="toggle-row"><div class="toggle"><input type="checkbox"/><div class="tslider"></div></div>Only publish if import has changes</label>
                <label class="toggle-row"><div class="toggle"><input type="checkbox" checked/><div class="tslider"></div></div>Email on error only</label>
              </div>
            </div>
            <div class="fg"><label>Notification Email</label><input type="email" placeholder="Enter email…"/></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Schedule</h3></div>
        <div class="card-body">
          <div class="form-grid cols3">
            <div class="fg"><label>Frequency</label><select><option ${p.trigger.startsWith('Once')?'selected':''}>Once</option><option ${p.trigger.startsWith('Every')?'selected':''}>Every day</option><option>Every week</option></select></div>
            <div class="fg"><label>Start Date</label><input type="text" value="${p.trigger.includes('01/20')?'01/20/2026':p.trigger.includes('01/13')?'01/13/2026':p.trigger.includes('03/11')?'03/11/2026':'05/05/2026'}"/></div>
            <div class="fg"><label>Start Time</label><input type="text" value="${p.trigger.match(/\d+:\d+[AP]M/)?.[0]||'—'}"/></div>
            <div class="fg"><label>End Date <span style="font-weight:400;text-transform:none;color:#c1c7d0">(optional)</span></label><input type="text" placeholder="No end date"/></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Steps</h3></div>
        <div class="card-body">
          <div class="section-links">
            <button class="section-btn" onclick="alert('Data Processing')">⚙ Data Processing <span style="color:#9ca3af">›</span></button>
            <button class="section-btn" onclick="alert('Publishing')">🚀 Publishing <span style="color:#9ca3af">›</span></button>
          </div>
        </div>
      </div>
      ${p.lastRun!=='—'?`
      <div class="card">
        <div class="card-hdr"><h3>Run History</h3><span style="font-size:11px;color:#9ca3af">Last runs</span></div>
        <table class="tbl">
          <thead><tr><th>Step</th><th>Data Source</th><th>Started</th><th>Ended</th><th>Status</th><th>Details</th><th>Logs</th></tr></thead>
          <tbody>
            <tr class="tbl-separator"><td colspan="7">Run started: ${p.lastRun}</td></tr>
            <tr>
              <td>Publish</td>
              <td>Karens Cluster</td>
              <td>${p.lastRun}</td>
              <td>${p.lastRun}</td>
              <td><span class="badge ${p.lastResult==='success'?'b-success':'b-error'}">${p.lastResult}</span></td>
              <td style="font-size:11px;max-width:180px">${p.lastResult==='success'?'Publish to DirectoryAccess completed and enabled':'Finished with errors — check logs'}</td>
              <td><a href="#" class="log-link" onclick="alert('Trace ID: 630be6c6-e097-4a97-9e8c-18795141c376');return false">View logs ↗</a></td>
            </tr>
          </tbody>
        </table>
      </div>`:''}`;
  }
  main.appendChild(right);
}

// ─── DIRECTORY FIELDS ────────────────────────────────────────────────────────
function renderDirFields(main) {
  const sel = selectedItem['dir-fields'] ?? null;

  const left = el('div','left');
  left.innerHTML=`
    <div class="left-hdr"><span>Directory Fields</span><button class="btn-add" onclick="alert('Add Field')">+ Add</button></div>
    <div class="left-list">
      ${dirFields.map((f,i)=>`
        <div class="list-item ${sel===i?'selected':''}" onclick="selectItem('dir-fields',${i})">
          <div class="list-item-row">
            <span class="list-item-name">${f.name}</span>
            ${f.ro?'<span class="badge b-ro" style="font-size:9px">read-only</span>':''}
          </div>
          <span class="list-item-sub">${f.type}${f.disambiguation?' · disambig':''}${f.allowAccess?' · directory access':''}</span>
        </div>`).join('')}
    </div>`;
  main.appendChild(left);

  const right = el('div','right');
  if(sel===null){
    right.innerHTML=emptyState('Select a directory field to view its settings');
  } else {
    const f = dirFields[sel];
    right.innerHTML=`
      <div class="card">
        <div class="action-bar">
          <button class="btn btn-default" onclick="alert('Save')">Save</button>
          <button class="btn btn-ghost" onclick="alert('Undo')">Undo</button>
          <div class="btn-spacer"></div>
          <button class="btn btn-danger" onclick="if(confirm('Deleting this field will result in data loss. Proceed?'))alert('Deleted')">Delete</button>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr">
          <h3>${f.name}</h3>
          <div style="display:flex;gap:6px">
            ${f.ro?'<span class="badge b-ro">read-only</span>':''}
            ${f.allowAccess?'<span class="badge b-success">directory access</span>':''}
            ${f.disambiguation?'<span class="badge b-ready">disambiguation</span>':''}
          </div>
        </div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg"><label>Field Name</label><input type="text" value="${f.name}" ${f.ro?'readonly style="background:#f9fafb"':''}/></div>
            <div class="fg"><label>Field Type</label><select ${f.ro?'disabled':''}>
              <option ${f.type==='Property'?'selected':''}>Property</option>
              <option>Spoken Name</option><option>Preposition</option>
            </select></div>
            <div class="fg full"><label>Description</label><textarea placeholder="Describe this field…"></textarea></div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Spoken Names &amp; Prepositions</h3></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg">
              <label>Spoken Names</label>
              <div style="display:flex;gap:6px;margin-bottom:6px"><input type="text" placeholder="Add spoken name…"/><button class="btn btn-default" style="white-space:nowrap">+ Add</button></div>
              <select multiple size="3" style="border:1px solid #d1d5db;border-radius:5px;width:100%;font-size:12px;padding:4px"></select>
            </div>
            <div class="fg">
              <label>Prepositions</label>
              <div style="display:flex;gap:6px;margin-bottom:6px"><input type="text" placeholder="Add preposition…"/><button class="btn btn-default" style="white-space:nowrap">+ Add</button></div>
              <select multiple size="3" style="border:1px solid #d1d5db;border-radius:5px;width:100%;font-size:12px;padding:4px"></select>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-hdr"><h3>Usage &amp; Impact</h3></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="fg">
              <label>Used in Data Sources</label>
              <div style="border:1px solid #e2e6ed;border-radius:5px;padding:8px;min-height:60px;font-size:12px;color:#374151">
                ${f.usedIn.length?f.usedIn.map(s=>`<span style="display:inline-block;background:#ede9fe;color:#5b21b6;border-radius:4px;padding:2px 7px;margin:2px;font-size:11px">${s}</span>`).join(''):'<span style="color:#c1c7d0">None</span>'}
              </div>
            </div>
            <div class="fg">
              <label>Used in Record Filters for Views</label>
              <div style="border:1px solid #e2e6ed;border-radius:5px;padding:8px;min-height:60px;font-size:12px;color:#9ca3af">None</div>
            </div>
            <div class="fg full">
              <div class="toggles-row">
                <label class="toggle-row"><div class="toggle"><input type="checkbox" ${f.allowAccess?'checked':''}/><div class="tslider"></div></div>Allow Directory Access</label>
                <label class="toggle-row"><div class="toggle"><input type="checkbox" ${f.disambiguation?'checked':''}/><div class="tslider"></div></div>Used For Disambiguation</label>
              </div>
            </div>
            ${f.disambiguation?`
            <div class="fg full">
              <label>Disambiguation Order</label>
              <div style="border:1px solid #e2e6ed;border-radius:5px;padding:8px;font-size:12px;color:#374151">
                <span style="display:inline-block;background:#dbeafe;color:#1d4ed8;border-radius:4px;padding:2px 7px;margin:2px;font-size:11px">Tiebreaker</span>
              </div>
            </div>`:''}
          </div>
          ${f.ro?'<div class="warn" style="margin-top:12px">⚠ Deleting this field will result in data loss in the data sources listed above.</div>':''}
        </div>
      </div>`;
  }
  main.appendChild(right);
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function el(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
function emptyState(msg){return `<div class="right-empty"><svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="8" width="28" height="24" rx="3" stroke="#9ca3af" stroke-width="1.5"/><path d="M13 15h14M13 20h10M13 25h7" stroke="#9ca3af" stroke-width="1.5" stroke-linecap="round"/></svg><p>${msg}</p></div>`;}

// ─── INIT ─────────────────────────────────────────────────────────────────────
(async () => {
  const main = document.getElementById('main-content');
  main.innerHTML = '<div class="right-empty"><p>Loading data from Supabase…</p></div>';
  try {
    await loadData();
    render();
  } catch (e) {
    main.innerHTML = `<div class="right-empty">
      <svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="16" stroke="#ef4444" stroke-width="1.5"/><path d="M20 12v10M20 27v2" stroke="#ef4444" stroke-width="1.5" stroke-linecap="round"/></svg>
      <p style="color:#dc2626;font-weight:600">Failed to load data</p>
      <p style="color:#6b7280;font-size:11px;max-width:340px;text-align:center">${e.message}</p>
      <p style="color:#9ca3af;font-size:11px;margin-top:6px">Run this in a terminal, then reload:<br><code style="background:#f3f4f6;padding:3px 7px;border-radius:4px">kubectl port-forward -n supabase svc/supabase-supabase-rest 3333:3000</code></p>
    </div>`;
  }
})();

/* ================================
   Inventory App (single-file JS)
   - All themes
   - Settings (localStorage)
   - Chart.js
   - CSV import/export
   - Toasts, keyboard shortcuts
   - Custom cursor
   ================================= */

/* ---------- Helpers ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const toast = (msg, type = 'info') => {
  const c = $('#toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.style.cssText = `background:#111;color:#fff;padding:10px;border-radius:8px;margin-bottom:8px;opacity:0;transform:translateY(6px)`;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(()=>{ el.style.opacity=1; el.style.transform='translateY(0)'; },10);
  setTimeout(()=>{ el.style.opacity=0; el.style.transform='translateY(6px)'; setTimeout(()=>el.remove(),350)}, 3000);
};

/* ---------- Data Storage ---------- */
let inventory = JSON.parse(localStorage.getItem('inventory_v2')) || [];
let settings = JSON.parse(localStorage.getItem('inv_settings_v2')) || {
  theme:'glass', accent:'#2563eb', font:'Poppins,Inter,system-ui', fontSize:14, bgImage:''
};

/* sample seed if empty */
if(!inventory.length){
  inventory = [
    {name:'Steel Rods', category:'Raw', qty:12, min:5, max:50, created:Date.now()},
    {name:'Plastic Granules', category:'Raw', qty:4, min:5, max:100, created:Date.now()},
    {name:'Finished Box A', category:'Finished', qty:32, min:10, max:200, created:Date.now()},
    {name:'Glue 500ml', category:'Consumable', qty:2, min:5, max:40, created:Date.now()}
  ];
  localStorage.setItem('inventory_v2', JSON.stringify(inventory));
}

/* ---------- UI state ---------- */
let editIndex = null;

/* ---------- DOM refs ---------- */
const viewEls = $$('.view');
const navBtns = $$('.nav-btn');
const modal = $('#modal');
const activityList = $('#activityList');
const chartCanvas = $('#chartStock');
let chartInst = null;

/* ---------- THEME MANAGEMENT ---------- */
const themes = ['glass','cyber','minimal','pro','gaming'];
function applySettings(){
  document.body.classList.remove(...themes.map(t=>`theme-${t}`));
  document.body.classList.add(`theme-${settings.theme}`);
  document.documentElement.style.setProperty('--accent', settings.accent);
  document.documentElement.style.setProperty('--font-family', settings.font);
  document.documentElement.style.setProperty('--fs', settings.fontSize + 'px');
  if(settings.bgImage){
    document.body.style.backgroundImage = `url("${settings.bgImage}")`;
    document.body.style.backgroundSize = 'cover';
    document.body.style.backgroundRepeat = 'no-repeat';
  } else {
    document.body.style.backgroundImage = '';
  }
  $('#themeSelect').value = settings.theme;
  $('#accentColor').value = settings.accent;
  $('#fontSelect').value = settings.font;
  $('#fontSize').value = settings.fontSize;
  $('#bgImage').value = settings.bgImage || '';
}
applySettings();

/* ---------- Navigation ---------- */
navBtns.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    navBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const v = btn.dataset.view;
    viewEls.forEach(el=> el.classList.toggle('active', el.id === 'view-'+v));
    $('#pageTitle').textContent = btn.textContent.trim();
  });
});

/* ---------- Custom cursor ---------- */
(function cursorInit(){
  const cur = $('#custom-cursor');
  document.addEventListener('mousemove', e=>{
    cur.style.left = e.clientX + 'px';
    cur.style.top = e.clientY + 'px';
  });
  document.addEventListener('mousedown', ()=>{
    cur.style.transform = 'translate(-50%,-50%) scale(1.6)';
    cur.style.width='22px'; cur.style.height='22px';
  });
  document.addEventListener('mouseup', ()=>{
    cur.style.transform='translate(-50%,-50%) scale(1)';
    cur.style.width='12px'; cur.style.height='12px';
  });
})();

/* ---------- Modal (Add/Edit) ---------- */
$('#openAddModal').addEventListener('click', ()=>openModal());
$('#btnAddFloat').addEventListener('click', ()=>openModal());
$('#cancelModal').addEventListener('click', closeModal);
$('#saveItem').addEventListener('click', saveItem);

function openModal(item = null, idx = null){
  editIndex = idx;
  modal.style.display = 'flex';
  if(item){
    $('#modalTitle').textContent = 'Edit Item';
    $('#fName').value = item.name;
    $('#fCategory').value = item.category || '';
    $('#fQty').value = item.qty;
    $('#fMin').value = item.min || 5;
    $('#fMax').value = item.max || '';
  } else {
    $('#modalTitle').textContent = 'Add Item';
    $('#fName').value=''; $('#fCategory').value=''; $('#fQty').value=1; $('#fMin').value=5; $('#fMax').value='';
  }
  $('#fName').focus();
}

function closeModal(){
  modal.style.display = 'none';
  editIndex = null;
}

function saveItem(){
  const name = $('#fName').value.trim();
  if(!name){ toast('Please add a name','error'); return; }
  const category = $('#fCategory').value.trim() || 'General';
  const qty = Number($('#fQty').value || 0);
  const min = Number($('#fMin').value || 5);
  const max = Number($('#fMax').value || 0) || null;
  if(editIndex !== null){
    inventory[editIndex] = {...inventory[editIndex], name, category, qty, min, max};
    pushActivity(`Updated ${name}`);
    toast('Item updated','success');
  } else {
    inventory.push({name, category, qty, min, max, created: Date.now()});
    pushActivity(`Added ${name}`);
    toast('Item added','success');
  }
  persist();
  closeModal();
  renderInventory();
  updateDashboard();
  updateChart();
}

/* ---------- CRUD UI ---------- */
function renderInventory(){
  const tbody = $('#inventoryTable tbody');
  tbody.innerHTML = '';
  const filter = $('#filterStock').value;
  const sort = $('#sortBy').value;

  let list = [...inventory];

  // filter
  if(filter === 'low') list = list.filter(i => i.qty <= 5);
  if(filter === 'healthy') list = list.filter(i => i.qty > 5);

  // sort
  if(sort === 'name') list.sort((a,b)=>a.name.localeCompare(b.name));
  if(sort === 'qty_desc') list.sort((a,b)=>b.qty - a.qty);
  if(sort === 'qty_asc') list.sort((a,b)=>a.qty - b.qty);

  list.forEach(item => {
    const row = document.createElement('tr');
    const statusTxt = item.qty <= (item.min||5) ? '<span class="low">Low</span>' : '<span class="good">Good</span>';

    // FIX: get correct index from original inventory array
    const idx = inventory.indexOf(item);

    row.innerHTML = `
      <td>${idx+1}</td>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.category||'')}</td>
      <td>${item.qty}</td>
      <td>${item.min||5}</td>
      <td>${item.max||''}</td>
      <td>${statusTxt}</td>
      <td class="actions-col">
        <button class="small" onclick="quickAdd(${idx})">+Q</button>
        <button class="small" onclick="openEdit(${idx})">Edit</button>
        <button class="small" onclick="deleteItem(${idx})">Delete</button>
      </td>
    `;
    tbody.appendChild(row);
  });
}

function quickAdd(idx){
  const amount = prompt('Add quantity (enter number):','1');
  if(amount === null) return;
  const n = Number(amount);
  if(isNaN(n)){ toast('Invalid number'); return; }
  inventory[idx].qty += n;
  persist(); renderInventory(); updateDashboard(); updateChart(); pushActivity(`Added ${n} to ${inventory[idx].name}`);
}

function openEdit(idx){
  openModal(inventory[idx], idx);
}

function deleteItem(idx){
  if(!confirm('Delete item?')) return;
  const name = inventory[idx].name;
  inventory.splice(idx,1);
  persist(); renderInventory(); updateDashboard(); updateChart(); pushActivity(`Deleted ${name}`);
  toast('Item deleted','info');
}

/* ---------- Persist ---------- */
function persist(){
  localStorage.setItem('inventory_v2', JSON.stringify(inventory));
}

/* ---------- Dashboard / Stats ---------- */
function updateDashboard(){
  const total = inventory.length;
  const totalQty = inventory.reduce((s,i)=>s + (Number(i.qty)||0), 0);
  const low = inventory.filter(i => i.qty <= (i.min||5)).length;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statQty').textContent = totalQty;
  document.getElementById('statLow').textContent = low;
  document.getElementById('statHealthy').textContent = total - low;
}
updateDashboard();

/* ---------- Activity log ---------- */
function pushActivity(msg){
  const li = document.createElement('li');
  li.textContent = `${new Date().toLocaleString()}: ${msg}`;
  activityList.prepend(li);
  while(activityList.children.length > 30) activityList.removeChild(activityList.lastChild);
}
pushActivity('App loaded');

/* ---------- Chart (Chart.js) ---------- */
function updateChart(){
  const labels = inventory.map(i => i.name);
  const data = inventory.map(i => i.qty);
  if(chartInst) chartInst.destroy();
  chartInst = new Chart(chartCanvas.getContext('2d'), {
    type:'bar',
    data:{labels, datasets:[{label:'Quantity', data, backgroundColor: Array(data.length).fill(getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#2563eb')} ] },
    options:{responsive:true, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}}}
  });
}
updateChart();

/* ---------- Search & filters ---------- */
$('#globalSearch').addEventListener('input', (e)=>{
  const q = e.target.value.toLowerCase();
  $$('#inventoryTable tbody tr').forEach(row=>{
    const name = row.children[1].textContent.toLowerCase();
    row.style.display = name.includes(q) ? '' : 'none';
  });
});
$('#filterStock').addEventListener('change', renderInventory);
$('#sortBy').addEventListener('change', renderInventory);

/* ---------- Export / Import CSV ---------- */
function exportCSV(){
  const header = ['name','category','qty','min','max','created'];
  const rows = inventory.map(i => [i.name, i.category, i.qty, i.min||'', i.max||'', i.created||'']);
  const csv = [header, ...rows].map(r => r.map(c=>`"${String(c||'').replaceAll('"','""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'inventory_export.csv'; a.click(); URL.revokeObjectURL(url);
  toast('Exported CSV','success');
}
$('#btnExport').addEventListener('click', exportCSV);

$('#importCsv').addEventListener('change', async (e)=>{
  const f = e.target.files[0]; if(!f) return;
  const txt = await f.text();
  const rows = txt.split(/\r?\n/).filter(Boolean).map(r=>parseCsvRow(r));
  if(!rows.length) { toast('CSV empty','error'); return; }
  const header = rows[0].map(h=>h.toLowerCase());
  const data = rows.slice(1).map(r => {
    const obj = {};
    r.forEach((col, i)=> obj[header[i]] = col);
    return {
      name: obj.name || 'unnamed',
      category: obj.category || 'Imported',
      qty: Number(obj.qty || 0),
      min: Number(obj.min || 5) || 5,
      max: obj.max ? Number(obj.max) : null,
      created: obj.created ? Number(obj.created) : Date.now()
    };
  });
  inventory = inventory.concat(data);
  persist(); renderInventory(); updateDashboard(); updateChart(); pushActivity('Imported CSV');
  toast('Imported CSV','success');
  e.target.value = '';
});

function parseCsvRow(line){
  const re = /("([^"]*)"|[^,]+|)(?:,|$)/g;
  const vals = [];
  let m;
  while((m = re.exec(line)) && m[0] !== '') {
    let v = m[2] ?? m[1];
    if(v && v.startsWith('"') && v.endsWith('"')) v = v.slice(1,-1);
    vals.push((v ?? '').replace(/\0/g,''));
  }
  return vals.map(s => s === '' ? '' : s);
}

$('#btnExportChart').addEventListener('click', ()=>{
  const url = chartCanvas.toDataURL('image/png',1.0);
  const a = document.createElement('a'); a.href = url; a.download = 'stock_chart.png'; a.click();
  toast('Chart downloaded','success');
});

/* ---------- Settings UI ---------- */
$('#btnSaveSettings').addEventListener('click', ()=>{
  settings.theme = $('#themeSelect').value;
  settings.accent = $('#accentColor').value;
  settings.font = $('#fontSelect').value;
  settings.fontSize = Number($('#fontSize').value);
  settings.bgImage = $('#bgImage').value.trim();
  localStorage.setItem('inv_settings_v2', JSON.stringify(settings));
  applySettings();
  toast('Settings saved','success');
});
$('#btnResetSettings').addEventListener('click', ()=>{
  localStorage.removeItem('inv_settings_v2');
  settings = {theme:'glass', accent:'#2563eb', font:'Poppins,Inter,system-ui', fontSize:14, bgImage:''};
  applySettings();
  toast('Settings reset','info');
});
$('#themeSelect').addEventListener('change', (e)=>{ settings.theme = e.target.value; applySettings(); });

$('#btnThemePrev').addEventListener('click', ()=>{
  const i = themes.indexOf(settings.theme);
  settings.theme = themes[(i-1 + themes.length)%themes.length]; applySettings(); localStorage.setItem('inv_settings_v2', JSON.stringify(settings));
});
$('#btnThemeNext').addEventListener('click', ()=>{
  const i = themes.indexOf(settings.theme);
  settings.theme = themes[(i+1) % themes.length]; applySettings(); localStorage.setItem('inv_settings_v2', JSON.stringify(settings));
});

/* ---------- Keyboard shortcuts ---------- */
document.addEventListener('keydown', (e)=>{
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n'){ e.preventDefault(); openModal(); }
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'){ e.preventDefault(); $('#globalSearch').focus(); }
});

/* ---------- Small utilities ---------- */
function escapeHtml(s){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); }

/* ---------- Init render ---------- */
renderInventory();
updateDashboard();
updateChart();

/* expose certain functions for inline onclick in table rows */
window.deleteItem = deleteItem;
window.openEdit = openEdit;
window.quickAdd = quickAdd;

/* ---------- small UI polish styles for toasts ---------- */
(function addToastStyles(){
  const s = document.createElement('style');
  s.innerHTML = `
    #toastContainer{position:fixed;right:18px;top:18px;z-index:9999;max-width:320px}
    .toast{box-shadow:0 6px 20px rgba(2,6,23,0.12)}
  `;
  document.head.appendChild(s);
})();

/* ---------- Escape hatch: expose DB to console for debugging ---------- */
window.__INV = {inventory, settings, save: persist, reload: ()=>{inventory=JSON.parse(localStorage.getItem('inventory_v2')||'[]'); renderInventory(); updateDashboard(); updateChart();}};

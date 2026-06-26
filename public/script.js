// ═══════════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════════

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

function authFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
}

async function checkAuth(res) {
  if (res.status === 401 || res.status === 403) {
    window.location.href = '/';
    return true;
  }
  return false;
}

async function logout() {
  await authFetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/';
}

function showToast(message, type = 'error') {
  const existing = document.getElementById('toast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.id = 'toast';
  t.textContent = message;
  t.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);
    background:${type === 'error' ? '#c0392b' : '#27ae60'};color:#fff;padding:12px 24px;
    border-radius:8px;font-size:14px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,.2);
    max-width:90vw;text-align:center;`;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

// ═══════════════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════════════

let departments = [];
let faculties   = [];
let subjects    = [];
let sections    = [];
let timetables  = {};

// ═══════════════════════════════════════════════════════════════════
// DATA LOADING
// ═══════════════════════════════════════════════════════════════════

async function loadAllData() {
  const [dR, fR, secR, subR, ttR] = await Promise.all([
    authFetch('/api/department'),
    authFetch('/api/faculty'),
    authFetch('/api/section'),
    authFetch('/api/subject'),
    authFetch('/api/timetable')
  ]);
  if (await checkAuth(dR)) return;

  departments = await dR.json();
  faculties   = await fR.json();
  sections    = await secR.json();
  subjects    = await subR.json();

  const allTT = await ttR.json();
  timetables  = {};
  allTT.forEach(tt => { timetables[tt.sectionId] = tt.grid; });

  renderCounts();
  renderDepartments();
  renderSectionSelects();
  renderFacultySelects();
  renderSubjectSelects();
  renderTimetableSelects();
}

// ═══════════════════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════════════════

function showSection(secId) {
  document.querySelectorAll('.section').forEach(el => el.classList.remove('active'));
  const target = document.getElementById(secId);
  if (target) target.classList.add('active');
  if (secId === 'facultySchedule') renderFacultySchedules();
}

function renderCounts() {
  document.getElementById('deptCount').textContent    = departments.length;
  document.getElementById('sectionCount').textContent = sections.length;
  document.getElementById('facultyCount').textContent = faculties.length;
  document.getElementById('subjectCount').textContent = subjects.length;
}

// ═══════════════════════════════════════════════════════════════════
// DEPARTMENTS
// ═══════════════════════════════════════════════════════════════════

async function addDepartment() {
  const input = document.getElementById('departmentName');
  const name  = input.value.trim();
  const btn   = document.getElementById('addDeptBtn');
  if (!name) return;
  btn.disabled = true;
  try {
    const res  = await authFetch('/api/department', { method: 'POST', body: JSON.stringify({ name }) });
    if (await checkAuth(res)) return;
    const data = await res.json();
    if (!res.ok) { showToast(data.message || 'Failed to add department'); return; }
    input.value = '';
    await loadAllData();
    showToast('Department added', 'success');
  } finally { btn.disabled = false; }
}

async function deleteDepartment(id) {
  const dept = departments.find(d => d._id === id);
  if (!dept) return;
  const rel = {
    s: sections.filter(s  => s.deptId  === id).length,
    f: faculties.filter(f => f.deptId  === id).length,
    sb: subjects.filter(s => s.deptId  === id).length
  };
  if (!confirm(`Delete "${dept.name}"?\nPermanently removes:\n• ${rel.s} section(s)\n• ${rel.f} faculty member(s)\n• ${rel.sb} subject(s)\n• All timetables`)) return;
  const res = await authFetch(`/api/department/${id}`, { method: 'DELETE' });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to delete department'); return; }
  await loadAllData();
}

function openEditDeptModal(id) {
  const dept = departments.find(d => d._id === id);
  if (!dept) return;
  document.getElementById('editDeptId').value   = dept._id;
  document.getElementById('editDeptName').value = dept.name;
  document.getElementById('editDeptModal').style.display = 'flex';
}

async function updateDepartment() {
  const id   = document.getElementById('editDeptId').value;
  const name = document.getElementById('editDeptName').value.trim();
  if (!name) { showToast('Name is required'); return; }
  const res  = await authFetch(`/api/department/${id}`, { method: 'PUT', body: JSON.stringify({ name }) });
  if (await checkAuth(res)) return;
  const data = await res.json();
  if (!res.ok) { showToast(data.message || 'Failed to update'); return; }
  document.getElementById('editDeptModal').style.display = 'none';
  await loadAllData();
  showToast('Department updated', 'success');
}

function renderDepartments() {
  const tbody = document.getElementById('departmentTable');
  tbody.innerHTML = '<tr><th>#</th><th>Department name</th><th>Actions</th></tr>';
  departments.forEach((d, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${i+1}</td><td>${escapeHtml(d.name)}</td>
      <td>
        <button class="btn-sm" data-action="editDept" data-id="${escapeHtml(d._id)}">Edit</button>
        <button class="btn-sm btn-del" data-action="deleteDept" data-id="${escapeHtml(d._id)}">Delete</button>
      </td>`;
    tbody.appendChild(tr);
  });
}

// ═══════════════════════════════════════════════════════════════════
// SECTIONS
// ═══════════════════════════════════════════════════════════════════

function renderSectionSelects() {
  const opts = departments.map(d =>
    `<option value="${escapeHtml(d._id)}">${escapeHtml(d.name)}</option>`).join('');
  document.getElementById('sectionDept').innerHTML     = opts;
  document.getElementById('editSectionDept').innerHTML = opts;
  renderSections();
}

async function addSection() {
  const name   = document.getElementById('sectionName').value.trim();
  const deptId = document.getElementById('sectionDept').value;
  const btn    = document.getElementById('addSectionBtn');
  if (!name || !deptId) return;
  btn.disabled = true;
  try {
    const res  = await authFetch('/api/section', { method: 'POST', body: JSON.stringify({ name, deptId }) });
    if (await checkAuth(res)) return;
    const data = await res.json();
    if (!res.ok) { showToast(data.message || 'Failed to add section'); return; }
    document.getElementById('sectionName').value = '';
    await loadAllData();
    showToast('Section added', 'success');
  } finally { btn.disabled = false; }
}

async function deleteSection(id) {
  if (!confirm('Delete this section and its timetable?')) return;
  const res = await authFetch(`/api/section/${id}`, { method: 'DELETE' });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to delete'); return; }
  await loadAllData();
}

function openEditSectionModal(id) {
  const sec = sections.find(s => s._id === id);
  if (!sec) return;
  document.getElementById('editSectionId').value   = sec._id;
  document.getElementById('editSectionName').value = sec.name;
  document.getElementById('editSectionDept').value = sec.deptId;
  document.getElementById('editSectionModal').style.display = 'flex';
}

async function updateSection() {
  const id     = document.getElementById('editSectionId').value;
  const name   = document.getElementById('editSectionName').value.trim();
  const deptId = document.getElementById('editSectionDept').value;
  if (!name) { showToast('Name is required'); return; }
  const res = await authFetch(`/api/section/${id}`, { method: 'PUT', body: JSON.stringify({ name, deptId }) });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to update'); return; }
  document.getElementById('editSectionModal').style.display = 'none';
  await loadAllData();
  showToast('Section updated', 'success');
}

function renderSections() {
  const tbody = document.getElementById('sectionTable');
  tbody.innerHTML = '<tr><th>#</th><th>Section name</th><th>Department</th><th>Actions</th></tr>';
  sections.forEach((s, i) => {
    const dept = departments.find(d => d._id === s.deptId);
    const tr   = document.createElement('tr');
    tr.innerHTML = `<td>${i+1}</td><td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(dept ? dept.name : '—')}</td>
      <td>
        <button class="btn-sm" data-action="editSection" data-id="${escapeHtml(s._id)}">Edit</button>
        <button class="btn-sm btn-del" data-action="deleteSection" data-id="${escapeHtml(s._id)}">Delete</button>
      </td>`;
    tbody.appendChild(tr);
  });
}

// ═══════════════════════════════════════════════════════════════════
// FACULTIES
// ═══════════════════════════════════════════════════════════════════

function renderFacultySelects() {
  const opts = departments.map(d =>
    `<option value="${escapeHtml(d._id)}">${escapeHtml(d.name)}</option>`).join('');
  document.getElementById('facultyDept').innerHTML     = opts;
  document.getElementById('editFacultyDept').innerHTML = opts;
  document.getElementById('facultyFilter').innerHTML   =
    '<option value="">All departments</option>' + opts;
  renderFaculties();
}

async function addFaculty() {
  const name       = document.getElementById('facultyName').value.trim();
  const deptId     = document.getElementById('facultyDept').value;
  const btn        = document.getElementById('addFacultyBtn');
  if (!name || !deptId) { showToast('Name and department are required'); return; }
  btn.disabled = true;
  try {
    const res  = await authFetch('/api/faculty', {
      method: 'POST', body: JSON.stringify({ name, deptId })
    });
    if (await checkAuth(res)) return;
    const data = await res.json();
    if (!res.ok) { showToast(data.message || 'Failed to add faculty'); return; }
    document.getElementById('facultyName').value = '';
    await loadAllData();
    showToast('Faculty added', 'success');
  } finally { btn.disabled = false; }
}

async function deleteFaculty(id) {
  const fac = faculties.find(f => f._id === id);
  if (!confirm(`Delete "${fac ? fac.name : 'this faculty'}"? They will be removed from all timetables.`)) return;
  const res = await authFetch(`/api/faculty/${id}`, { method: 'DELETE' });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to delete'); return; }
  await loadAllData();
}

function openEditFacultyModal(id) {
  const fac = faculties.find(f => f._id === id);
  if (!fac) return;
  document.getElementById('editFacultyId').value       = fac._id;
  document.getElementById('editFacultyName').value     = fac.name;
  document.getElementById('editFacultyDept').value     = fac.deptId;
  document.getElementById('editFacultyModal').style.display = 'flex';
}

async function updateFaculty() {
  const id         = document.getElementById('editFacultyId').value;
  const name       = document.getElementById('editFacultyName').value.trim();
  const deptId     = document.getElementById('editFacultyDept').value;
  if (!name) { showToast('Name is required'); return; }
  const res = await authFetch(`/api/faculty/${id}`, {
    method: 'PUT', body: JSON.stringify({ name, deptId })
  });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to update'); return; }
  document.getElementById('editFacultyModal').style.display = 'none';
  await loadAllData();
  showToast('Faculty updated', 'success');
}

function renderFaculties() {
  const filterVal = document.getElementById('facultyFilter').value;
  const tbody     = document.getElementById('facultyTable');
  tbody.innerHTML = '<tr><th>#</th><th>Name</th><th>Home dept</th><th>Actions</th></tr>';
  faculties
    .filter(f => !filterVal || f.deptId === filterVal)
    .forEach((f, i) => {
      const dept = departments.find(d => d._id === f.deptId);
      const tr   = document.createElement('tr');
      tr.innerHTML = `
        <td>${i+1}</td>
        <td>${escapeHtml(f.name)}</td>
        <td>${escapeHtml(dept ? dept.name : '—')}</td>
        <td>
          <button class="btn-sm" data-action="editFaculty" data-id="${escapeHtml(f._id)}">Edit</button>
          <button class="btn-sm btn-del" data-action="deleteFaculty" data-id="${escapeHtml(f._id)}">Delete</button>
        </td>`;
      tbody.appendChild(tr);
    });
}

// ═══════════════════════════════════════════════════════════════════
// SUBJECTS — Phase 3: faculty dropdown shows ALL faculty across depts
// ═══════════════════════════════════════════════════════════════════

function renderSubjectSelects() {
  const deptOpts = departments.map(d =>
    `<option value="${escapeHtml(d._id)}">${escapeHtml(d.name)}</option>`).join('');
  document.getElementById('subjectDept').innerHTML   = deptOpts;
  document.getElementById('subjectFilter').innerHTML =
    '<option value="">All departments</option>' + deptOpts;
  renderAllFacultyDropdown('subjectFaculty');
  renderSubjects();
}

// Build a faculty dropdown grouped by department — used in Add Subject
// and Edit Subject so admin can pick any faculty from any department
function renderAllFacultyDropdown(selectId, selectedId = '') {
  const sel = document.getElementById(selectId);
  if (!sel) return;

  // Group faculties by department
  const byDept = {};
  faculties.forEach(f => {
    if (!byDept[f.deptId]) byDept[f.deptId] = [];
    byDept[f.deptId].push(f);
  });

  let html = '<option value="">— Select faculty —</option>';
  departments.forEach(d => {
    const dFacs = byDept[d._id];
    if (!dFacs || dFacs.length === 0) return;
    html += `<optgroup label="${escapeHtml(d.name)}">`;
    dFacs.forEach(f => {
      const selected = f._id === selectedId ? 'selected' : '';
      html += `<option value="${escapeHtml(f._id)}" ${selected}>${escapeHtml(f.name)}</option>`;
    });
    html += '</optgroup>';
  });
  sel.innerHTML = html;
}

async function addSubject() {
  const name           = document.getElementById('subjectName').value.trim();
  const deptId         = document.getElementById('subjectDept').value;
  const facId          = document.getElementById('subjectFaculty').value;
  const isLab          = document.getElementById('subjectIsLab').checked;
  const btn            = document.getElementById('addSubjectBtn');

  if (!name || !deptId) { showToast('Subject name and department are required'); return; }
  if (!facId) { showToast('Please assign a faculty member'); return; }

  btn.disabled = true;
  try {
    const res  = await authFetch('/api/subject', {
      method: 'POST', body: JSON.stringify({ name, deptId, facId, isLab })
    });
    if (await checkAuth(res)) return;
    const data = await res.json();
    if (!res.ok) { showToast(data.message || 'Failed to add subject'); return; }
    document.getElementById('subjectName').value = '';
    document.getElementById('subjectIsLab').checked = false;
    await loadAllData();
    showToast('Subject added', 'success');
  } finally { btn.disabled = false; }
}

async function deleteSubject(id) {
  if (!confirm('Delete this subject? It will be removed from all timetables.')) return;
  const res = await authFetch(`/api/subject/${id}`, { method: 'DELETE' });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to delete'); return; }
  await loadAllData();
}

function openEditSubjectModal(id) {
  const sub = subjects.find(s => s._id === id);
  if (!sub) return;
  document.getElementById('editSubjectId').value            = sub._id;
  document.getElementById('editSubjectDeptId').value        = sub.deptId;
  document.getElementById('editSubjectName').value          = sub.name;
  document.getElementById('editSubjectIsLab').checked       = sub.isLab || false;
  // Show ALL faculty grouped by dept, pre-select current assignment
  renderAllFacultyDropdown('editSubjectFaculty', sub.facId || '');
  document.getElementById('editSubjectModal').style.display = 'flex';
}

async function updateSubject() {
  const id             = document.getElementById('editSubjectId').value;
  const deptId         = document.getElementById('editSubjectDeptId').value;
  const name           = document.getElementById('editSubjectName').value.trim();
  const facId          = document.getElementById('editSubjectFaculty').value;
  const isLab          = document.getElementById('editSubjectIsLab').checked;
  if (!name) { showToast('Name is required'); return; }
  const res = await authFetch(`/api/subject/${id}`, {
    method: 'PUT', body: JSON.stringify({ name, deptId, facId: facId || null, isLab })
  });
  if (await checkAuth(res)) return;
  if (!res.ok) { showToast('Failed to update'); return; }
  document.getElementById('editSubjectModal').style.display = 'none';
  await loadAllData();
  showToast('Subject updated', 'success');
}

function renderSubjects() {
  const filterVal = document.getElementById('subjectFilter').value;
  const tbody     = document.getElementById('subjectTable');
  tbody.innerHTML = '<tr><th>#</th><th>Subject</th><th>Dept</th><th>Faculty <small>(home dept)</small></th><th>Lab</th><th>Actions</th></tr>';

  subjects
    .filter(s => !filterVal || s.deptId === filterVal)
    .forEach((s, i) => {
      const dept    = departments.find(d => d._id === s.deptId);
      const fac     = faculties.find(f  => f._id  === s.facId);
      const facDept = fac ? departments.find(d => d._id === fac.deptId) : null;
      // Show faculty name + their home department in brackets
      const facDisplay = fac
        ? `${escapeHtml(fac.name)} <span class="hint">(${escapeHtml(facDept ? facDept.name : '?')})</span>`
        : '<span class="unassigned">Unassigned</span>';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${i+1}</td>
        <td>${escapeHtml(s.name)}</td>
        <td>${escapeHtml(dept ? dept.name : '—')}</td>
        <td>${facDisplay}</td>
        <td>${s.isLab ? '<span class="badge-lab">Lab</span>' : '—'}</td>
        <td>
          <button class="btn-sm" data-action="editSubject" data-id="${escapeHtml(s._id)}">Edit</button>
          <button class="btn-sm btn-del" data-action="deleteSubject" data-id="${escapeHtml(s._id)}">Delete</button>
        </td>`;
      tbody.appendChild(tr);
    });
}

// ═══════════════════════════════════════════════════════════════════
// TIMETABLE
// ═══════════════════════════════════════════════════════════════════


// ── AUTO-GENERATE TIMETABLE ────────────────────────────────────────
async function autoGenerateTimetable() {
  const sectionId = document.getElementById('timetableSection').value;
  const statusEl  = document.getElementById('timetableStatus');
  const btn       = document.getElementById('generateTimetableBtn');

  if (!sectionId) { showToast('Select a section first'); return; }

  btn.disabled    = true;
  btn.textContent = '⏳ Generating…';
  statusEl.innerHTML = '';

  try {
    const res  = await authFetch(`/api/timetable/generate/${sectionId}`, { method: 'POST' });
    if (await checkAuth(res)) return;
    const data = await res.json();

    if (!res.ok) {
      showToast(data.message || 'Generation failed');
      return;
    }

    // Store preview in memory — NOT saved to DB yet
    timetables[sectionId] = data.grid;

    const typeLabel = { theory: 'Theory-only', lab: 'Lab-only', mixed: 'Mixed (theory + lab)' };
    statusEl.innerHTML = `
      <div class="preview-banner">
        ⚡ Preview generated — Section type: <strong>${typeLabel[data.sectionType] || data.sectionType}</strong>.
        Review and adjust below, then click <strong>Save timetable</strong> to confirm.
        <button class="btn-secondary" id="discardPreviewBtn">Discard &amp; reload</button>
      </div>`;

    // Wire discard button
    document.getElementById('discardPreviewBtn').addEventListener('click', () => {
      statusEl.innerHTML = '';
      renderTimetable(); // reload from DB
    });

    buildTimetableDOM(sectionId);

  } finally {
    btn.disabled    = false;
    btn.textContent = '⚡ Auto-generate';
  }
}

function renderTimetableSelects() {
  const deptOpts = departments.map(d =>
    `<option value="${escapeHtml(d._id)}">${escapeHtml(d.name)}</option>`).join('');
  document.getElementById('timetableDept').innerHTML = deptOpts;
  updateTimetableSectionDropdown();
}

function updateTimetableSectionDropdown() {
  const deptId = document.getElementById('timetableDept').value;
  document.getElementById('timetableSection').innerHTML = sections
    .filter(s => s.deptId === deptId)
    .map(s => `<option value="${escapeHtml(s._id)}">${escapeHtml(s.name)}</option>`)
    .join('');
  renderTimetable();
}

async function renderTimetable() {
  const sectionId = document.getElementById('timetableSection').value;
  const container = document.getElementById('timetableTable');
  if (!sectionId) { container.innerHTML = ''; return; }

  const res = await authFetch(`/api/timetable/${sectionId}`);
  if (await checkAuth(res)) return;
  const data = await res.json();

  timetables[sectionId] = (data.grid && data.grid.length)
    ? data.grid
    : Array.from({ length: 6 }, () => Array(8).fill(null));

  buildTimetableDOM(sectionId);
}

// Build the timetable DOM from timetables[sectionId]
// Called both after fetch and after auto-generate preview
function buildTimetableDOM(sectionId) {
  const container = document.getElementById('timetableTable');
  const section   = sections.find(s => s._id === sectionId);
  if (!section) return;

  const deptSubs = subjects.filter(sub =>
    sub.deptId === section.deptId && sub.facId &&
    faculties.some(f => f._id === sub.facId)
  );

  const days  = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const table = document.createElement('table');
  table.className = 'timetable-grid';

  const headerRow = document.createElement('tr');
  headerRow.innerHTML = '<th></th>' +
    Array.from({ length: 8 }, (_, i) => `<th>Period ${i+1}</th>`).join('');
  table.appendChild(headerRow);

  for (let r = 0; r < 6; r++) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = days[r];
    tr.appendChild(th);

    for (let c = 0; c < 8; c++) {
      const td   = document.createElement('td');
      const cell = timetables[sectionId][r][c];

      // ── PARALLEL LAB BLOCK ───────────────────────────────────────
      // Cell is an array — two labs running simultaneously
      if (Array.isArray(cell)) {
        const partNum = cell[0]?.labPart || 1;

        if (partNum > 1) {
          // Continuation cells (L2, L3) — locked
          td.className = 'lab-cell lab-locked parallel-locked';
          const nameA = subjects.find(s => s._id === cell[0]?.subjectId)?.name || '?';
          const nameB = subjects.find(s => s._id === cell[1]?.subjectId)?.name || '?';
          td.innerHTML = `<span class="lab-part-label parallel-label">[L${partNum}] ${escapeHtml(nameA)} / ${escapeHtml(nameB)}</span>`;
        } else {
          // First cell — show names + remove button
          td.className = 'lab-cell lab-start parallel-start';
          const subA = subjects.find(s => s._id === cell[0]?.subjectId);
          const subB = subjects.find(s => s._id === cell[1]?.subjectId);
          const facA = faculties.find(f => f._id === cell[0]?.facultyId);
          const facB = faculties.find(f => f._id === cell[1]?.facultyId);
          td.innerHTML = `
            <span class="lab-part-label parallel-label">
              [L1] ${escapeHtml(subA ? subA.name : '?')} <span class="hint">(${escapeHtml(facA ? facA.name : '?')})</span>
              <br>/ ${escapeHtml(subB ? subB.name : '?')} <span class="hint">(${escapeHtml(facB ? facB.name : '?')})</span>
            </span>
            <button class="btn-remove-lab" data-section-id="${escapeHtml(sectionId)}" data-row="${r}" data-col="${c}">
              ✕ Remove
            </button>`;
        }
        tr.appendChild(td);
        continue;
      }

      // ── LAB CONTINUATION (L2 / L3) — locked ─────────────────────
      if (cell && cell.isLab && cell.labPart && cell.labPart > 1) {
        td.className = 'lab-cell lab-locked';
        const sub = subjects.find(s => s._id === cell.subjectId);
        td.innerHTML = `<span class="lab-part-label">[L${cell.labPart}] ${escapeHtml(sub ? sub.name : '?')}</span>`;
        tr.appendChild(td);
        continue;
      }

      // ── LAB START (L1) — show remove button ──────────────────────
      if (cell && cell.isLab && cell.labPart === 1) {
        td.className = 'lab-cell lab-start';
        const sub = subjects.find(s => s._id === cell.subjectId);
        const fac = faculties.find(f => f._id === cell.facultyId);
        td.innerHTML = `
          <span class="lab-part-label">[L1] ${escapeHtml(sub ? sub.name : '?')}</span>
          <br><small>${escapeHtml(fac ? fac.name : '')}</small>
          <button class="btn-remove-lab" data-section-id="${escapeHtml(sectionId)}" data-row="${r}" data-col="${c}">
            ✕ Remove lab
          </button>`;
        tr.appendChild(td);
        continue;
      }

      // ── NORMAL CELL — subject dropdown ────────────────────────────
      const sel = document.createElement('select');
      sel.dataset.sectionId = sectionId;
      sel.dataset.row = r;
      sel.dataset.col = c;
      sel.className   = 'period-select';

      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '--';
      sel.appendChild(empty);

      const cellSubjectId = cell?.subjectId;
      deptSubs.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub._id;
        const fac = faculties.find(f => f._id === sub.facId);
        opt.textContent = sub.isLab
          ? `[LAB] ${sub.name} — ${fac ? fac.name : '?'}`
          : `${sub.name} — ${fac ? fac.name : '?'}`;
        if (sub._id === cellSubjectId) opt.selected = true;
        sel.appendChild(opt);
      });

      td.appendChild(sel);
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }

  container.innerHTML = '';
  container.appendChild(table);
}

// Check if a faculty is already occupied at a given day/period
// Returns the conflicting section name, or null if free
function isFacultyBusy(facultyId, day, period, currentSectionId) {
  for (const sec of sections) {
    if (sec._id === currentSectionId) continue;
    const cell = timetables[sec._id]?.[day]?.[period];
    if (cell && cell.facultyId === facultyId) return sec.name;
  }
  return null;
}


// ═══════════════════════════════════════════════════════════════════
// WORKLOAD CONSTRAINT HELPERS
// Rules:
//   Theory-only section → max 4 theory periods/day per faculty
//   Lab-only section    → max 2 lab blocks/day per faculty (= 6 periods)
//   Mixed section       → max 2 theory + 1 lab block/day per faculty
// These limits apply PER FACULTY PER DAY across ALL sections.
// ═══════════════════════════════════════════════════════════════════

// Determine the type of a section based on its assigned subjects
function getSectionType(sectionId) {
  const section  = sections.find(s => s._id === sectionId);
  if (!section) return 'theory';
  const deptSubs = subjects.filter(s => s.deptId === section.deptId && s.facId);
  const hasTheory = deptSubs.some(s => !s.isLab);
  const hasLab    = deptSubs.some(s => s.isLab);
  if (hasTheory && hasLab) return 'mixed';
  if (hasLab)              return 'lab';
  return 'theory';
}

// Count how many theory periods and lab blocks a faculty has on a given day
// across ALL sections (excluding the section currently being edited)
function getFacultyDayLoad(facultyId, day, excludeSectionId) {
  let theoryCount = 0;
  let labBlocks   = 0; // count distinct lab blocks (labPart === 1 = start of a block)

  for (const sec of sections) {
    const tt = timetables[sec._id];
    if (!tt) continue;
    for (let c = 0; c < 8; c++) {
      const cell = tt[day]?.[c];
      if (!cell || cell.facultyId !== facultyId) continue;
      if (cell.isLab) {
        if (cell.labPart === 1) labBlocks++; // count each lab block once
      } else {
        theoryCount++;
      }
    }
  }

  // Also count periods already placed in the section being edited
  // (excludeSectionId is excluded from the loop above so we add it back here)
  const editTT = timetables[excludeSectionId];
  if (editTT) {
    for (let c = 0; c < 8; c++) {
      const cell = editTT[day]?.[c];
      if (!cell || cell.facultyId !== facultyId) continue;
      if (cell.isLab) {
        if (cell.labPart === 1) labBlocks++;
      } else {
        theoryCount++;
      }
    }
  }

  return { theoryCount, labBlocks };
}

// Check daily limit for a faculty given what is about to be assigned.
// Returns an error message string, or null if OK.
function checkDailyLimit(facultyId, day, sectionId, addingLab) {
  const type = getSectionType(sectionId);
  const { theoryCount, labBlocks } = getFacultyDayLoad(facultyId, day, null);

  if (type === 'theory') {
    // Max 4 theory periods/day
    if (!addingLab && theoryCount >= 4) {
      return `Daily limit reached: this faculty already has ${theoryCount} theory period(s) today (max 4 for a theory section).`;
    }
  } else if (type === 'lab') {
    // Max 2 lab blocks/day
    if (addingLab && labBlocks >= 2) {
      return `Daily limit reached: this faculty already has ${labBlocks} lab block(s) today (max 2 for a lab section).`;
    }
  } else {
    // Mixed: max 2 theory + 1 lab block/day
    if (!addingLab && theoryCount >= 2) {
      return `Daily limit reached: this faculty already has ${theoryCount} theory period(s) today (max 2 for a mixed section).`;
    }
    if (addingLab && labBlocks >= 1) {
      return `Daily limit reached: this faculty already has ${labBlocks} lab block(s) today (max 1 for a mixed section).`;
    }
  }
  return null; // OK
}

async function handlePeriodChange(sectionId, row, col, subjectId) {
  if (!timetables[sectionId])
    timetables[sectionId] = Array.from({ length: 6 }, () => Array(8).fill(null));

  // Clearing a cell
  if (!subjectId) {
    timetables[sectionId][row][col] = null;
    await saveTimetable(sectionId);
    return;
  }

  const sub = subjects.find(s => s._id === subjectId);
  if (!sub) return;

  if (!sub.facId) {
    showToast('This subject has no assigned faculty.');
    await renderTimetable();
    return;
  }

  const fac = faculties.find(f => f._id === sub.facId);
  const facName = fac ? fac.name : 'This faculty';

  // ── Lab subject ──────────────────────────────────────────────────
  if (sub.isLab) {
    // Must have 3 consecutive slots from col
    if (col + 2 > 7) {
      showToast('A lab block needs 3 consecutive periods. Not enough room — choose an earlier period.');
      await renderTimetable();
      return;
    }

    // Check all 3 slots: cross-section faculty conflict
    for (let offset = 0; offset < 3; offset++) {
      const conflict = isFacultyBusy(sub.facId, row, col + offset, sectionId);
      if (conflict) {
        showToast(`Conflict at Period ${col + offset + 1}: ${facName} is already teaching in "${conflict}".`);
        await renderTimetable();
        return;
      }
      // Check slot not already occupied in THIS section
      if (timetables[sectionId][row][col + offset]) {
        showToast(`Period ${col + offset + 1} is already occupied. Lab needs 3 consecutive free periods.`);
        await renderTimetable();
        return;
      }
    }

    // Check daily workload limit (counts as 1 lab block)
    const limitMsg = checkDailyLimit(sub.facId, row, sectionId, true);
    if (limitMsg) {
      showToast(limitMsg);
      await renderTimetable();
      return;
    }

    // All clear — place the 3-period lab block
    for (let offset = 0; offset < 3; offset++) {
      timetables[sectionId][row][col + offset] = {
        subjectId: sub._id,
        facultyId: sub.facId,
        isLab:     true,
        labStart:  offset === 0,
        labPart:   offset + 1
      };
    }
    await saveTimetable(sectionId);
    await renderTimetable();
    return;
  }

  // ── Theory subject ───────────────────────────────────────────────

  // Cross-section faculty conflict check
  const conflict = isFacultyBusy(sub.facId, row, col, sectionId);
  if (conflict) {
    showToast(`Conflict: ${facName} is already teaching in "${conflict}" at this time.`);
    await renderTimetable();
    return;
  }

  // Daily workload limit check
  const limitMsg = checkDailyLimit(sub.facId, row, sectionId, false);
  if (limitMsg) {
    showToast(limitMsg);
    await renderTimetable();
    return;
  }

  // All clear — place theory period
  timetables[sectionId][row][col] = { subjectId: sub._id, facultyId: sub.facId, isLab: false };
  await saveTimetable(sectionId);
}

async function saveTimetable(sectionId) {
  const sid = sectionId || document.getElementById('timetableSection').value;
  if (!sid) return;
  const res = await authFetch(`/api/timetable/${sid}`, {
    method: 'PUT', body: JSON.stringify(timetables[sid] || [])
  });
  if (await checkAuth(res)) return;
  if (!res.ok) showToast('Failed to save timetable');
}

// ═══════════════════════════════════════════════════════════════════
// FACULTY SCHEDULES
// ═══════════════════════════════════════════════════════════════════

async function renderFacultySchedules() {
  const res = await authFetch('/api/timetable');
  if (await checkAuth(res)) return;

  const allTT   = await res.json();
  const localTT = {};
  allTT.forEach(tt => { localTT[tt.sectionId] = tt.grid; });

  const days      = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const container = document.getElementById('facultySchedules');
  container.innerHTML = '';

  faculties.forEach(fac => {
    const grid = Array.from({ length: 6 }, () => Array(8).fill(null));

    sections.forEach(sec => {
      const tt = localTT[sec._id];
      if (!tt) return;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = tt[r]?.[c];
          if (!cell) continue;

          // Parallel lab cell — array of two entries
          if (Array.isArray(cell)) {
            const myEntry = cell.find(e => e && e.facultyId === fac._id);
            if (myEntry) {
              const sub = subjects.find(s => s._id === myEntry.subjectId);
              grid[r][c] = {
                subject:  sub ? sub.name : '?',
                section:  sec.name,
                isLab:    true,
                labPart:  myEntry.labPart || null,
                parallel: true
              };
            }
            continue;
          }

          // Single cell
          if (cell.facultyId === fac._id) {
            const sub = subjects.find(s => s._id === cell.subjectId);
            grid[r][c] = {
              subject:  sub ? sub.name : '?',
              section:  sec.name,
              isLab:    cell.isLab || false,
              labPart:  cell.labPart || null,
              parallel: false
            };
          }
        }
      }
    });

    // Count actual teaching periods this week
    let totalPeriods = 0;
    grid.forEach(row => row.forEach(cell => { if (cell) totalPeriods++; }));

    const heading = document.createElement('h3');
    const homeDept = departments.find(d => d._id === fac.deptId);
    heading.innerHTML = `${escapeHtml(fac.name)} <span class="hint">(${escapeHtml(homeDept ? homeDept.name : '?')})</span>
      <span class="workload-badge ok">${totalPeriods} periods/week</span>`;
    container.appendChild(heading);

    const table     = document.createElement('table');
    const headerRow = document.createElement('tr');
    headerRow.innerHTML = '<th></th>' +
      Array.from({ length: 8 }, (_, i) => `<th>P${i+1}</th>`).join('');
    table.appendChild(headerRow);

    for (let r = 0; r < 6; r++) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = days[r];
      tr.appendChild(th);
      for (let c = 0; c < 8; c++) {
        const td   = document.createElement('td');
        const cell = grid[r][c];
        if (cell) {
          td.className = cell.isLab ? 'lab-cell' : '';
          const label = cell.isLab ? `[L${cell.labPart}] ${cell.subject}` : cell.subject;
          td.innerHTML = `<strong>${escapeHtml(label)}</strong><br><small>${escapeHtml(cell.section)}</small>`;
        }
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }

    container.appendChild(table);

    const dlBtn = document.createElement('button');
    dlBtn.className          = 'btn';
    dlBtn.textContent        = 'Download schedule';
    dlBtn.dataset.action     = 'downloadFaculty';
    dlBtn.dataset.facultyId  = fac._id;
    container.appendChild(dlBtn);
    container.appendChild(document.createElement('hr'));
  });
}

// ═══════════════════════════════════════════════════════════════════
// DOWNLOADS
// ═══════════════════════════════════════════════════════════════════

function downloadTimetable() {
  const sectionId = document.getElementById('timetableSection').value;
  if (!sectionId) return;
  const section = sections.find(s => s._id === sectionId);
  const grid    = timetables[sectionId];
  if (!grid) return;

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const data = [['Day', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8']];
  for (let r = 0; r < 6; r++) {
    const row = [days[r]];
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      const sub  = cell ? subjects.find(s  => s._id === cell.subjectId) : null;
      const fac  = cell ? faculties.find(f => f._id === cell.facultyId) : null;
      row.push(sub ? `${sub.isLab ? '[LAB] ' : ''}${sub.name}${fac ? ` (${fac.name})` : ''}` : '');
    }
    data.push(row);
  }
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Timetable');
  XLSX.writeFile(wb, `${section ? section.name : 'Timetable'}.xlsx`);
}

function downloadFacultySchedule(facultyId) {
  const fac  = faculties.find(f => f._id === facultyId);
  if (!fac) return;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const grid = Array.from({ length: 6 }, () => Array(8).fill(''));
  sections.forEach(sec => {
    const tt = timetables[sec._id];
    if (!tt) return;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = tt[r]?.[c];
        if (cell && cell.facultyId === facultyId) {
          const sub = subjects.find(s => s._id === cell.subjectId);
          grid[r][c] = `${sub ? sub.name : '?'}${cell.isLab ? ` [L${cell.labPart}]` : ''} (${sec.name})`;
        }
      }
    }
  });
  const data = [['Day', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8']];
  for (let r = 0; r < 6; r++) data.push([days[r], ...grid[r]]);
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Schedule');
  XLSX.writeFile(wb, `${fac.name}_Schedule.xlsx`);
}


// Remove an entire 3-period lab block (single or parallel) starting at row/col
async function removeLabBlock(sectionId, row, col) {
  if (!timetables[sectionId]) return;
  const cell = timetables[sectionId][row][col];
  const isParallel = Array.isArray(cell);
  const msg = isParallel
    ? 'Remove this parallel lab block? Both labs and all 3 periods will be cleared.'
    : 'Remove this lab block? All 3 periods will be cleared.';
  if (!confirm(msg)) return;

  for (let offset = 0; offset < 3; offset++) {
    if (col + offset <= 7) {
      const c = timetables[sectionId][row][col + offset];
      if (c !== null && (Array.isArray(c) || c.isLab)) {
        timetables[sectionId][row][col + offset] = null;
      }
    }
  }
  await saveTimetable(sectionId);
  await renderTimetable();
  showToast('Lab block removed', 'success');
}

// ═══════════════════════════════════════════════════════════════════
// GLOBAL EVENT DELEGATION — zero inline handlers anywhere
// ═══════════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {

  // Navigation
  document.getElementById('mainNav').addEventListener('click', e => {
    const btn = e.target.closest('[data-section]');
    if (btn) showSection(btn.dataset.section);
  });

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', logout);

  // Departments
  document.getElementById('addDeptBtn').addEventListener('click', addDepartment);
  document.getElementById('departmentName').addEventListener('keydown', e => { if (e.key === 'Enter') addDepartment(); });
  document.getElementById('updateDeptBtn').addEventListener('click', updateDepartment);
  document.getElementById('closeEditDeptBtn').addEventListener('click', () => {
    document.getElementById('editDeptModal').style.display = 'none';
  });
  document.getElementById('departmentTable').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'editDept')   openEditDeptModal(btn.dataset.id);
    if (btn.dataset.action === 'deleteDept') deleteDepartment(btn.dataset.id);
  });

  // Sections
  document.getElementById('addSectionBtn').addEventListener('click', addSection);
  document.getElementById('updateSectionBtn').addEventListener('click', updateSection);
  document.getElementById('closeEditSectionBtn').addEventListener('click', () => {
    document.getElementById('editSectionModal').style.display = 'none';
  });
  document.getElementById('sectionTable').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'editSection')   openEditSectionModal(btn.dataset.id);
    if (btn.dataset.action === 'deleteSection') deleteSection(btn.dataset.id);
  });

  // Faculties
  document.getElementById('addFacultyBtn').addEventListener('click', addFaculty);
  document.getElementById('updateFacultyBtn').addEventListener('click', updateFaculty);
  document.getElementById('closeEditFacultyBtn').addEventListener('click', () => {
    document.getElementById('editFacultyModal').style.display = 'none';
  });
  document.getElementById('facultyFilter').addEventListener('change', renderFaculties);
  document.getElementById('facultyTable').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'editFaculty')   openEditFacultyModal(btn.dataset.id);
    if (btn.dataset.action === 'deleteFaculty') deleteFaculty(btn.dataset.id);
  });

  // Subjects
  document.getElementById('addSubjectBtn').addEventListener('click', addSubject);
  document.getElementById('subjectFilter').addEventListener('change', renderSubjects);
  document.getElementById('updateSubjectBtn').addEventListener('click', updateSubject);
  document.getElementById('closeEditSubjectBtn').addEventListener('click', () => {
    document.getElementById('editSubjectModal').style.display = 'none';
  });
  document.getElementById('subjectTable').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'editSubject')   openEditSubjectModal(btn.dataset.id);
    if (btn.dataset.action === 'deleteSubject') deleteSubject(btn.dataset.id);
  });

  // Timetable
  document.getElementById('generateTimetableBtn').addEventListener('click', autoGenerateTimetable);
  document.getElementById('timetableDept').addEventListener('change', updateTimetableSectionDropdown);
  document.getElementById('timetableSection').addEventListener('change', renderTimetable);
  document.getElementById('saveTimetableBtn').addEventListener('click', () => {
    const sid = document.getElementById('timetableSection').value;
    saveTimetable(sid).then(() => showToast('Timetable saved', 'success'));
  });
  document.getElementById('downloadTimetableBtn').addEventListener('click', downloadTimetable);
  document.getElementById('timetableTable').addEventListener('change', e => {
    const sel = e.target.closest('.period-select');
    if (!sel) return;
    handlePeriodChange(sel.dataset.sectionId, +sel.dataset.row, +sel.dataset.col, sel.value);
  });

  // Remove lab block button (appears on lab start cell)
  document.getElementById('timetableTable').addEventListener('click', e => {
    const btn = e.target.closest('.btn-remove-lab');
    if (!btn) return;
    removeLabBlock(btn.dataset.sectionId, +btn.dataset.row, +btn.dataset.col);
  });

  // Faculty schedule download buttons
  document.getElementById('facultySchedules').addEventListener('click', e => {
    const btn = e.target.closest('[data-action="downloadFaculty"]');
    if (btn) downloadFacultySchedule(btn.dataset.facultyId);
  });

  // Close modals on backdrop click
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.style.display = 'none';
    });
  });

  loadAllData();
});

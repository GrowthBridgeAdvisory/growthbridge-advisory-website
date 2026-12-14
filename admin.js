(() => {
  'use strict';
  const API = 'https://script.google.com/macros/s/AKfycbxPAgolUREIFIMFFTbOcrhoAtvogQ9EGhBreMPSxDQXXEE9sQUcg_fOdS7wyrfegfdECw/exec';
  const $ = id => document.getElementById(id);
  const state = { token: sessionStorage.getItem('gbaAdminToken') || '', tab: 'candidates', candidates: [], enquiries: [] };
  const loginPanel = $('loginPanel'), dashboard = $('dashboard'), loginForm = $('loginForm');
  const esc = value => String(value == null || value === '' ? '—' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const showStatus = (el, message, type='') => { el.textContent = message; el.className = `status ${type}`; };

  async function api(payload) {
    const response = await fetch(API, { method:'POST', mode:'cors', redirect:'follow', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(payload) });
    if (!response.ok) throw new Error(`Server returned HTTP ${response.status}`);
    const data = await response.json();
    if (!data.success) throw new Error(data.message || 'The request could not be completed.');
    return data;
  }
  function signedIn() {
    loginPanel.hidden = true; dashboard.hidden = false; $('logoutButton').hidden = false;
    loadRecords();
  }
  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('loginButton'); button.disabled = true; button.textContent = 'Signing in…';
    showStatus($('loginStatus'), 'Verifying access…');
    try {
      const result = await api({ action:'adminLogin', password:$('adminPassword').value });
      state.token = result.token; sessionStorage.setItem('gbaAdminToken', state.token);
      $('adminPassword').value = ''; signedIn();
    } catch (error) { showStatus($('loginStatus'), error.message, 'error'); }
    finally { button.disabled = false; button.innerHTML = 'Sign in <span>↗</span>'; }
  });
  $('logoutButton').addEventListener('click', () => {
    state.token = ''; sessionStorage.removeItem('gbaAdminToken'); state.candidates = []; state.enquiries = [];
    dashboard.hidden = true; loginPanel.hidden = false; $('logoutButton').hidden = true;
    showStatus($('loginStatus'), 'You have signed out.', 'success');
  });
  $('refreshButton').addEventListener('click', loadRecords);
  $('searchInput').addEventListener('input', renderTable);
  document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
    state.tab = button.dataset.tab;
    document.querySelectorAll('.tab').forEach(tab => { const active = tab === button; tab.classList.toggle('active', active); tab.setAttribute('aria-selected', String(active)); });
    $('searchInput').value = ''; renderTable();
  }));
  $('closeDialog').addEventListener('click', () => $('detailDialog').close());
  $('detailDialog').addEventListener('click', event => { if (event.target === $('detailDialog')) $('detailDialog').close(); });

  async function loadRecords() {
    const button = $('refreshButton'); button.disabled = true; button.textContent = 'Refreshing…';
    showStatus($('dashboardStatus'), 'Loading records from Google Sheets…');
    try {
      const data = await api({ action:'adminList', token:state.token });
      state.candidates = data.candidates || []; state.enquiries = data.enquiries || [];
      $('candidateCount').textContent = state.candidates.length;
      $('enquiryCount').textContent = state.enquiries.length;
      $('newCandidateCount').textContent = state.candidates.filter(x => String(x.profileStatus).toLowerCase() === 'new').length;
      $('newEnquiryCount').textContent = state.enquiries.filter(x => String(x.leadStatus).toLowerCase() === 'new').length;
      $('lastUpdated').textContent = `Updated ${new Date(data.generatedAt || Date.now()).toLocaleString()}`;
      renderTable(); showStatus($('dashboardStatus'), 'Data refreshed successfully.', 'success');
    } catch (error) {
      if (/session has expired/i.test(error.message)) { state.token = ''; sessionStorage.removeItem('gbaAdminToken'); dashboard.hidden = true; loginPanel.hidden = false; $('logoutButton').hidden = true; showStatus($('loginStatus'), 'Your session expired. Please sign in again.', 'error'); }
      else showStatus($('dashboardStatus'), error.message, 'error');
    } finally { button.disabled = false; button.textContent = '↻ Refresh data'; }
  }
  function renderTable() {
    const isCandidate = state.tab === 'candidates';
    const rows = isCandidate ? state.candidates : state.enquiries;
    const q = $('searchInput').value.trim().toLowerCase();
    const filtered = rows.filter(row => Object.values(row).some(value => String(value || '').toLowerCase().includes(q)));
    const cols = isCandidate ? [
      ['fullName','Candidate'],['email','Email'],['mobile','Mobile'],['designation','Designation'],['city','Location'],['totalExperience','Experience'],['availability','Availability'],['profileStatus','Status'],['submittedAt','Submitted']
    ] : [
      ['companyName','Company'],['contactPerson','Contact'],['email','Email'],['category','Enquiry type'],['expectedTimeline','Timeline'],['leadStatus','Status'],['submittedAt','Submitted']
    ];
    $('tableHead').innerHTML = `<tr>${cols.map(([,label]) => `<th>${esc(label)}</th>`).join('')}</tr>`;
    $('recordCount').textContent = `${filtered.length} record${filtered.length === 1 ? '' : 's'}`;
    if (!filtered.length) { $('tableBody').innerHTML = `<tr><td class="empty" colspan="${cols.length}">No matching records found.</td></tr>`; return; }
    $('tableBody').innerHTML = filtered.map((row, i) => `<tr data-index="${rows.indexOf(row)}">${cols.map(([key], col) => `<td>${col === 0 ? `<span class="record-name">${esc(row[key])}</span>` : key.toLowerCase().includes('status') ? `<span class="pill">${esc(row[key])}</span>` : esc(row[key])}</td>`).join('')}</tr>`).join('');
    $('tableBody').querySelectorAll('tr[data-index]').forEach(tr => tr.addEventListener('click', () => openDetails(rows[Number(tr.dataset.index)], isCandidate)));
  }
  function safeHttpUrl(value) { try { const u = new URL(String(value)); return ['https:','http:'].includes(u.protocol) ? u.href : ''; } catch (_) { return ''; } }
  function openDetails(row, isCandidate) {
    $('detailTitle').textContent = isCandidate ? (row.fullName || 'Candidate profile') : (row.companyName || 'Business enquiry');
    const fields = isCandidate ? [
      ['Submission ID','id'],['Submitted at','submittedAt'],['Full name','fullName'],['Email','email'],['Mobile','mobile'],['Current designation','designation'],['Current organisation','organisation'],['Total experience','totalExperience'],['Relevant experience','relevantExperience'],['Primary skills','primarySkills'],['Secondary skills','secondarySkills'],['Technology / domain','technologyDomain'],['Certifications','certifications'],['Availability','availability'],['Currently on bench','onBench'],['Serving notice','servingNotice'],['Actively exploring','activelyExploring'],['Current CTC','currentCtc'],['Expected CTC','expectedCtc'],['Current city','city'],['Preferred locations','preferredLocations'],['Work preference','workPreference'],['LinkedIn','linkedinUrl'],['Profile status','profileStatus'],['Talent consent','talentConsent'],['Marketing consent','marketingConsent']
    ] : [
      ['Enquiry ID','id'],['Submitted at','submittedAt'],['Company','companyName'],['Company website','companyWebsite'],['Industry','industry'],['Contact person','contactPerson'],['Designation','designation'],['Email','email'],['Phone','phone'],['Enquiry category','category'],['Requirement summary','requirementSummary'],['Role / skill details','roleSkillDetails'],['Expected timeline','expectedTimeline'],['Budget','budget'],['Privacy consent','privacyConsent'],['Lead status','leadStatus']
    ];
    let html = fields.map(([label,key]) => `<div class="detail-item ${['primarySkills','secondarySkills','requirementSummary','roleSkillDetails','preferredLocations'].includes(key) ? 'full' : ''}"><span>${esc(label)}</span><p>${key === 'linkedinUrl' && safeHttpUrl(row[key]) ? `<a href="${esc(safeHttpUrl(row[key]))}" target="_blank" rel="noopener noreferrer">Open LinkedIn profile ↗</a>` : esc(row[key])}</p></div>`).join('');
    if (isCandidate && row.resumeFileId) {
      const url = `https://drive.google.com/file/d/${encodeURIComponent(row.resumeFileId)}/view`;
      html += `<div class="detail-item full"><span>Resume</span><p><a href="${url}" target="_blank" rel="noopener noreferrer">${esc(row.resumeFileName || 'Open resume')} ↗</a> <small>(Requires authorised Google Drive access)</small></p></div>`;
    }
    $('detailContent').innerHTML = html; $('detailDialog').showModal();
  }
  if (state.token) signedIn();
})();

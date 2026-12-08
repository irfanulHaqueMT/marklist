/* Student Marklist Generator - vanilla JS, no frameworks.
   PDF export uses html2pdf.js (loaded from CDN in index.html). */
(() => {
  'use strict';

  /* ---------- Helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const num = v => (v === '' || v == null ? NaN : Number(v));      // '' -> NaN so blanks are never valid
  const fmt = n => +Number(n).toFixed(2);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {                                                    // localStorage can be blocked, so always guard it
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }
  };

  const DEFAULT_GRADES = [
    { g: 'A+', min: 90 }, { g: 'A', min: 80 }, { g: 'B+', min: 70 },
    { g: 'B', min: 60 }, { g: 'C', min: 50 }, { g: 'D', min: 40 }, { g: 'F', min: 0 }
  ];
  const DEFAULT_SUBJECTS = ['English', 'Mathematics', 'Science', 'Social Science', 'Computer Science'];

  /* ---------- State ---------- */
  let subjects = [];
  let uid = 0;
  let grades = store.get('grades', DEFAULT_GRADES);
  let logo = store.get('logo', '');

  const STUDENT_FIELDS = [
    ['studentName', 'Student name'], ['regNo', 'Admission / register number'], ['acadYear', 'Academic year'],
    ['examName', 'Examination name'], ['className', 'Class'], ['division', 'Division'], ['examDate', 'Date of examination']
  ];

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  /* ---------- Subjects ---------- */
  const newSubject = (name = '') => ({ id: ++uid, name, max: '100', obt: '' });
  const resetSubjects = () => { subjects = DEFAULT_SUBJECTS.map(newSubject); };

  function renderSubjects() {
    const list = $('#subjectList');
    if (!subjects.length) {
      list.innerHTML = '<div class="empty">No subjects yet. Select “Add subject” to start.</div>';
      return updateSummary();
    }
    list.innerHTML = subjects.map((s, i) => `
      <div class="subj" data-id="${s.id}">
        <span class="sl">${i + 1}</span>
        <label class="name"><span>Subject</span><input data-f="name" value="${esc(s.name)}" autocomplete="off" aria-label="Subject ${i + 1} name"></label>
        <label><span>Max marks</span><input data-f="max" type="number" min="1" step="0.01" inputmode="decimal" value="${esc(s.max)}" aria-label="Maximum marks"></label>
        <label><span>Marks obtained</span><input data-f="obt" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(s.obt)}" aria-label="Marks obtained"></label>
        <div class="pct"><span>Percentage</span><b>-</b></div>
        <button type="button" class="icon-btn" data-act="remove" aria-label="Remove subject ${i + 1}">✕</button>
        <small class="err"></small>
      </div>`).join('');
    list.querySelectorAll('.subj').forEach(row => updateRow(row, subjects.find(s => s.id == row.dataset.id)));
    updateSummary();
  }

  /* Live message for a single subject row (negative / above max / bad max) */
  function rowMsg(s) {
    const m = num(s.max), o = num(s.obt);
    if (s.max !== '' && !(m > 0)) return 'Maximum marks must be greater than 0.';
    if (s.obt !== '' && o < 0) return 'Marks cannot be negative.';
    if (s.obt !== '' && m > 0 && o > m) return `Marks obtained cannot exceed the maximum (${fmt(m)}).`;
    return '';
  }
  const rowOk = s => s.name.trim() && num(s.max) > 0 && num(s.obt) >= 0 && num(s.obt) <= num(s.max);

  function updateRow(row, s) {
    const msg = rowMsg(s), m = num(s.max), o = num(s.obt);
    row.querySelector('.err').textContent = msg;
    row.querySelector('[data-f=max]').classList.toggle('invalid', s.max !== '' && !(m > 0));
    row.querySelector('[data-f=obt]').classList.toggle('invalid', !!msg && s.max !== '' && m > 0);
    row.querySelector('.pct b').textContent = (m > 0 && o >= 0 && o <= m) ? fmt(o / m * 100) + '%' : '-';
  }

  /* ---------- Grading ---------- */
  const sortedGrades = () => [...grades].filter(x => x.g.trim() && !isNaN(num(x.min))).sort((a, b) => b.min - a.min);
  function gradeFor(pct) {
    const list = sortedGrades();
    return (list.find(x => pct >= x.min) || list[list.length - 1] || { g: '-' }).g;
  }
  function renderGrades() {
    $('#gradeList').innerHTML = grades.map((x, i) => `
      <div class="grade" data-i="${i}">
        <input data-f="g" value="${esc(x.g)}" aria-label="Grade name" maxlength="4">
        <input data-f="min" type="number" min="0" max="100" step="0.01" value="${esc(x.min)}" aria-label="Minimum percentage">
        <button type="button" class="icon-btn" data-act="rmgrade" aria-label="Remove grade">✕</button>
      </div>`).join('');
  }

  /* ---------- Calculations ---------- */
  const passMark = () => { const p = num($('#passMark').value); return isNaN(p) ? 40 : p; };

  function calc() {
    const ok = subjects.filter(s => num(s.max) > 0 && num(s.obt) >= 0 && num(s.obt) <= num(s.max));
    const totMax = ok.reduce((a, s) => a + num(s.max), 0);
    const totObt = ok.reduce((a, s) => a + num(s.obt), 0);
    const pct = totMax ? totObt / totMax * 100 : 0;
    const each = !$('#requireEach').checked || ok.every(s => num(s.obt) / num(s.max) * 100 >= passMark());
    return { totMax, totObt, pct, grade: totMax ? gradeFor(pct) : '-', pass: totMax > 0 && pct >= passMark() && each, has: totMax > 0 };
  }

  function updateSummary() {
    const c = calc(), r = $('#sResult');
    $('#sMax').textContent = fmt(c.totMax);
    $('#sObt').textContent = fmt(c.totObt);
    $('#sPct').textContent = c.pct.toFixed(2) + '%';
    $('#sGrade').textContent = c.grade;
    r.textContent = c.has ? (c.pass ? 'PASS' : 'FAIL') : '-';
    r.className = 'badge' + (c.has ? (c.pass ? ' pass' : ' fail') : '');
  }

  /* ---------- Validation ---------- */
  function validate() {
    document.querySelectorAll('.invalid').forEach(e => e.classList.remove('invalid'));
    const errs = [], bad = el => el && el.classList.add('invalid');

    if (!$('#schoolName').value.trim()) { errs.push('Enter the school name.'); bad($('#schoolName')); }
    STUDENT_FIELDS.forEach(([id, label]) => {
      if (!$('#' + id).value.trim()) { errs.push(`${label} is required.`); bad($('#' + id)); }
    });
    const p = num($('#passMark').value);
    if (isNaN(p) || p < 0 || p > 100) { errs.push('Pass mark must be between 0 and 100.'); bad($('#passMark')); }
    if (!sortedGrades().length) errs.push('Add at least one grade with a minimum percentage.');

    if (!subjects.length) errs.push('Add at least one subject.');
    subjects.forEach((s, i) => {
      const row = $(`.subj[data-id="${s.id}"]`);
      const n = `Subject ${i + 1}`;
      if (!s.name.trim()) { errs.push(`${n}: enter a subject name.`); bad(row.querySelector('[data-f=name]')); }
      if (!(num(s.max) > 0)) { errs.push(`${n}: maximum marks must be greater than 0.`); bad(row.querySelector('[data-f=max]')); }
      else if (s.obt === '' || isNaN(num(s.obt))) { errs.push(`${n}: enter the marks obtained.`); bad(row.querySelector('[data-f=obt]')); }
      else if (num(s.obt) < 0) { errs.push(`${n}: marks cannot be negative.`); bad(row.querySelector('[data-f=obt]')); }
      else if (num(s.obt) > num(s.max)) { errs.push(`${n}: marks obtained exceed the maximum.`); bad(row.querySelector('[data-f=obt]')); }
    });

    const box = $('#errors');
    if (errs.length) {
      box.innerHTML = `<strong>Fix ${errs.length} issue${errs.length > 1 ? 's' : ''} first:</strong><ul>${errs.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`;
      box.hidden = false;
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    box.hidden = true;
    return true;
  }

  /* ---------- Marklist preview ---------- */
  const fmtDate = v => v ? new Date(v + 'T00:00:00').toLocaleDateString('en-GB') : '';

  function buildPreview() {
    const c = calc(), v = id => esc($('#' + id).value.trim());
    const rows = subjects.map((s, i) => {
      const low = num(s.obt) / num(s.max) * 100 < passMark();
      return `<tr><td class="c">${i + 1}</td><td>${esc(s.name.trim())}</td><td class="c">${fmt(num(s.max))}</td><td class="c ${low ? 'low' : ''}">${fmt(num(s.obt))}${low ? ' *' : ''}</td></tr>`;
    }).join('');
    const scale = sortedGrades().map(x => `${esc(x.g)} (${fmt(x.min)}%+)`).join(' · ');

    $('#marklist').innerHTML = `
      <div class="ml-head">
        ${logo ? `<img src="${logo}" alt="School logo">` : ''}
        <div><h3>${v('schoolName')}</h3>${$('#schoolAddress').value.trim() ? `<p>${v('schoolAddress')}</p>` : ''}</div>
      </div>
      <div class="ml-title"><h4>${v('examName')} – Marklist</h4><p>Academic Year ${v('acadYear')}</p></div>
      <div class="ml-info">
        <div><b>Student Name:</b> ${v('studentName')}</div><div><b>Register No.:</b> ${v('regNo')}</div>
        <div><b>Class:</b> ${v('className')}</div><div><b>Division:</b> ${v('division')}</div>
        <div><b>Date of Examination:</b> ${fmtDate($('#examDate').value)}</div>
      </div>
      <table><thead><tr><th style="width:12mm">Sl No</th><th>Subject</th><th style="width:32mm">Maximum Marks</th><th style="width:32mm">Marks Obtained</th></tr></thead>
        <tbody>${rows}</tbody></table>
      <table class="ml-sum"><tbody>
        <tr><td>Total Maximum Marks</td><td>${fmt(c.totMax)}</td></tr>
        <tr><td>Total Marks Obtained</td><td>${fmt(c.totObt)}</td></tr>
        <tr><td>Overall Percentage</td><td>${c.pct.toFixed(2)}%</td></tr>
        <tr><td>Grade</td><td>${esc(c.grade)}</td></tr>
        <tr><td>Final Result</td><td class="${c.pass ? 'ml-pass' : 'ml-fail'}">${c.pass ? 'PASS' : 'FAIL'}</td></tr>
      </tbody></table>
      <p class="ml-scale">Pass mark: ${fmt(passMark())}%${$('#requireEach').checked ? ' (in each subject and overall)' : ''}. * = below pass mark. Grades: ${scale}</p>
      <div class="ml-foot"><div>Teacher’s Signature</div><div>Date: ${new Date().toLocaleDateString('en-GB')}</div><div>Principal’s Signature</div></div>`;

    $('#previewSection').hidden = false;
    fitPreview();
  }

  /* Scale the fixed-size A4 sheet down so it never overflows small screens */
  function fitPreview() {
    const wrap = $('#previewWrap'), sc = $('#scaler');
    if ($('#previewSection').hidden) return;
    const s = Math.min(1, (wrap.clientWidth - 24) / sc.offsetWidth);
    sc.style.transform = `scale(${s})`;
    wrap.style.height = (sc.offsetHeight * s + 24) + 'px';
  }

  /* ---------- Actions ---------- */
  function preview() {
    if (!validate()) return false;
    buildPreview();
    $('#previewSection').scrollIntoView({ behavior: 'smooth' });
    return true;
  }

  async function downloadPdf() {
    if (!validate()) return;
    buildPreview();
    if (typeof html2pdf === 'undefined') {
      toast('PDF library could not load (check your internet). Use Print and choose “Save as PDF”.');
      return;
    }
    const name = ($('#regNo').value + '_' + $('#studentName').value).trim().replace(/[^\w\-]+/g, '_');
    toast('Creating PDF…');
    try {
      await html2pdf().set({
        margin: 10,
        filename: `Marklist_${name}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.ml-foot'] }
      }).from($('#marklist')).save();
      toast('PDF downloaded.');
    } catch (e) {
      console.error(e);
      toast('Could not create the PDF. Try Print instead.');
    }
  }

  function printSheet() {
    if (!validate()) return;
    buildPreview();
    setTimeout(() => window.print(), 100);
  }

  function resetForm() {
    if (!confirm('Reset the form? Student details and all subjects will be cleared. School details are kept.')) return;
    STUDENT_FIELDS.forEach(([id]) => { $('#' + id).value = ''; });
    resetSubjects(); renderSubjects();
    $('#errors').hidden = true; $('#previewSection').hidden = true;
    document.querySelectorAll('.invalid').forEach(e => e.classList.remove('invalid'));
    toast('Form reset.');
  }

  /* ---------- Settings persistence ---------- */
  function saveSettings() {
    store.set('settings', {
      schoolName: $('#schoolName').value, schoolAddress: $('#schoolAddress').value,
      passMark: $('#passMark').value, requireEach: $('#requireEach').checked
    });
    store.set('grades', grades);
  }

  /* ---------- Init ---------- */
  function init() {
    // Class and division dropdowns
    $('#className').innerHTML = '<option value="">Select</option>' + Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join('');
    $('#division').innerHTML = '<option value="">Select</option>' + 'ABCDEFGH'.split('').map(d => `<option>${d}</option>`).join('');

    // Restore saved school settings
    const st = store.get('settings', {});
    $('#schoolName').value = st.schoolName || '';
    $('#schoolAddress').value = st.schoolAddress || '';
    $('#passMark').value = st.passMark || 40;
    $('#requireEach').checked = st.requireEach ?? true;
    $('#removeLogo').hidden = !logo;

    resetSubjects(); renderSubjects(); renderGrades();

    // Subject rows (event delegation keeps typing focus intact)
    const list = $('#subjectList');
    list.addEventListener('input', e => {
      const row = e.target.closest('.subj'); if (!row || !e.target.dataset.f) return;
      const s = subjects.find(x => x.id == row.dataset.id);
      s[e.target.dataset.f] = e.target.value;
      e.target.classList.remove('invalid');
      updateRow(row, s); updateSummary();
    });
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-act=remove]'); if (!b) return;
      const id = +b.closest('.subj').dataset.id;
      subjects = subjects.filter(s => s.id !== id);
      renderSubjects();
    });
    $('#addSubject').addEventListener('click', () => {
      subjects.push(newSubject()); renderSubjects();
      const names = list.querySelectorAll('[data-f=name]'); names[names.length - 1].focus();
    });
    $('#clearSubjects').addEventListener('click', () => {
      if (!subjects.length) return;
      if (confirm('Remove all subjects?')) { subjects = []; renderSubjects(); }
    });

    // Grading rows
    const gl = $('#gradeList');
    gl.addEventListener('input', e => {
      const i = +e.target.closest('.grade').dataset.i;
      grades[i][e.target.dataset.f] = e.target.dataset.f === 'min' ? num(e.target.value) : e.target.value;
      saveSettings(); updateSummary();
    });
    gl.addEventListener('click', e => {
      const b = e.target.closest('[data-act=rmgrade]'); if (!b) return;
      if (grades.length < 2) return toast('Keep at least one grade.');
      grades.splice(+b.closest('.grade').dataset.i, 1);
      renderGrades(); saveSettings(); updateSummary();
    });
    $('#addGrade').addEventListener('click', () => { grades.push({ g: '', min: 0 }); renderGrades(); });
    $('#resetGrades').addEventListener('click', () => {
      grades = DEFAULT_GRADES.map(x => ({ ...x })); renderGrades(); saveSettings(); updateSummary();
    });

    // Settings inputs
    ['schoolName', 'schoolAddress', 'passMark', 'requireEach'].forEach(id =>
      $('#' + id).addEventListener('input', () => { saveSettings(); updateSummary(); }));
    document.querySelectorAll('input, select').forEach(el =>
      el.addEventListener('input', () => el.classList.remove('invalid')));

    // Logo upload (stored as a data URL so it works inside the PDF)
    $('#logo').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      if (!f.type.startsWith('image/')) return toast('Choose an image file (PNG, JPG, SVG).');
      if (f.size > 1.5 * 1024 * 1024) return toast('Logo must be smaller than 1.5 MB.');
      const rd = new FileReader();
      rd.onload = () => { logo = rd.result; store.set('logo', logo); $('#removeLogo').hidden = false; toast('Logo added.'); };
      rd.readAsDataURL(f);
    });
    $('#removeLogo').addEventListener('click', () => {
      logo = ''; store.set('logo', ''); $('#logo').value = ''; $('#removeLogo').hidden = true; toast('Logo removed.');
    });

    // Main buttons
    $('#btnPreview').addEventListener('click', preview);
    $('#btnPdf').addEventListener('click', downloadPdf);
    $('#btnPrint').addEventListener('click', printSheet);
    $('#btnReset').addEventListener('click', resetForm);
    window.addEventListener('resize', fitPreview);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

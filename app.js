/* Nord Assignments - app logic */
(() => {
  'use strict';

  const STORAGE_KEY = 'nord-assignments-v1';
  const FOCUS_KEY = 'nord-assignments-focus-v1';

  // ---------- Utilities ----------
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const uid = () => 'a_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const escapeHtml = (s) => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const parseISO = (iso) => {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  };
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = (iso) => {
    const d = parseISO(iso);
    if (!d) return null;
    const t = startOfDay(new Date());
    return Math.round((startOfDay(d) - t) / 86400000);
  };
  const isThisWeek = (iso) => {
    const d = parseISO(iso);
    if (!d) return false;
    const now = startOfDay(new Date());
    const day = now.getDay(); // 0 Sun
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(now); monday.setDate(now.getDate() + mondayOffset);
    const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
    const dd = startOfDay(d);
    return dd >= monday && dd <= sunday;
  };
  const formatDue = (iso) => {
    const d = parseISO(iso);
    if (!d) return { text: 'No due date', className: '', sort: 999999 };
    const delta = diffDays(iso);
    const opts = { month: 'short', day: 'numeric' };
    const base = d.toLocaleDateString(undefined, opts);
    if (delta === 0) return { text: 'Due today', className: 'today', sort: 0 };
    if (delta < 0) return { text: `Overdue · ${base}`, className: 'overdue', sort: -1 };
    if (delta === 1) return { text: 'Due tomorrow', className: 'soon', sort: 1 };
    if (delta <= 3) return { text: `Due in ${delta} days`, className: 'soon', sort: delta };
    return { text: `Due ${base}`, className: '', sort: delta };
  };
  const priorityRank = { high: 0, medium: 1, low: 2 };
  const statusLabel = { todo: 'To do', inprogress: 'In progress', done: 'Done' };

  function toast(msg, type = 'info') {
    const wrap = $('toast-wrap');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 2850);
  }

  function debounce(fn, ms) {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  // ---------- Data ----------
  function loadAssignments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedAssignments();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return seedAssignments();
      return parsed;
    } catch {
      return seedAssignments();
    }
  }

  function seedAssignments() {
    const t = todayISO();
    const d = (offset) => {
      const dt = parseISO(t); dt.setDate(dt.getDate() + offset);
      dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
      return dt.toISOString().slice(0, 10);
    };
    return [
      { id: uid(), title: 'Read Chapter 6 and summarize key points', subject: 'History', due: d(1), priority: 'high', status: 'todo', notes: 'Focus on causes and consequences. Write a one-page summary.', createdAt: Date.now() - 500000, updatedAt: Date.now() - 500000 },
      { id: uid(), title: 'Physics problem set: Motion & Forces', subject: 'Physics', due: d(3), priority: 'medium', status: 'inprogress', notes: 'Problems 1-12. Double-check units on #7 and #9.', createdAt: Date.now() - 400000, updatedAt: Date.now() - 400000 },
      { id: uid(), title: 'Draft introduction for literature essay', subject: 'English', due: d(5), priority: 'medium', status: 'todo', notes: 'Thesis should connect theme to character development.', createdAt: Date.now() - 300000, updatedAt: Date.now() - 300000 },
      { id: uid(), title: 'Prepare for math quiz', subject: 'Math', due: d(0), priority: 'high', status: 'todo', notes: 'Review quadratic equations and graphing.', createdAt: Date.now() - 200000, updatedAt: Date.now() - 200000 },
      { id: uid(), title: 'Submit lab safety worksheet', subject: 'Chemistry', due: d(-2), priority: 'low', status: 'done', notes: 'Submitted online.', createdAt: Date.now() - 100000, updatedAt: Date.now() - 100000 }
    ];
  }

  let assignments = loadAssignments();
  let selectedId = assignments.length ? assignments[0].id : null;
  let activeFilter = 'all'; // all | today | upcoming | overdue | done
  let activeSubject = 'all';
  let searchQuery = '';
  let sortBy = 'due';
  let saveTimer = null;
  let pendingSave = false;

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments));
  }
  function scheduleSave(indicator = true) {
    pendingSave = true;
    if (indicator) setSaveState('unsaved');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      persist();
      pendingSave = false;
      setSaveState('saved');
    }, 350);
  }
  function flushSave() {
    if (pendingSave) {
      clearTimeout(saveTimer);
      persist();
      pendingSave = false;
    }
  }

  function setSaveState(state) {
    const el = $('save-indicator');
    const text = $('save-text');
    el.classList.remove('saving', 'unsaved');
    if (state === 'unsaved') { el.classList.add('unsaved'); text.textContent = 'Unsaved changes...'; }
    else if (state === 'saving') { el.classList.add('saving'); text.textContent = 'Saving...'; }
    else { text.textContent = 'All changes saved'; }
  }

  // ---------- Filtering / sorting ----------
  function matchesFilter(a) {
    if (activeSubject !== 'all' && (a.subject || '').toLowerCase() !== activeSubject.toLowerCase()) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = `${a.title} ${a.subject} ${a.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const delta = diffDays(a.due);
    switch (activeFilter) {
      case 'today': return a.status !== 'done' && delta === 0;
      case 'upcoming': return a.status !== 'done' && delta !== null && delta > 0;
      case 'overdue': return a.status !== 'done' && delta !== null && delta < 0;
      case 'done': return a.status === 'done';
      default: return true;
    }
  }

  function sortAssignments(list) {
    const copy = list.slice();
    copy.sort((a, b) => {
      if (sortBy === 'priority') {
        const pa = priorityRank[a.priority] ?? 9;
        const pb = priorityRank[b.priority] ?? 9;
        if (pa !== pb) return pa - pb;
      } else if (sortBy === 'subject') {
        const sa = (a.subject || 'zzz').toLowerCase();
        const sb = (b.subject || 'zzz').toLowerCase();
        if (sa !== sb) return sa.localeCompare(sb);
      } else if (sortBy === 'created') {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      // default: due date (and tiebreakers)
      const da = a.due ? parseISO(a.due).getTime() : Infinity;
      const db = b.due ? parseISO(b.due).getTime() : Infinity;
      if (da !== db) return da - db;
      const pa = priorityRank[a.priority] ?? 9;
      const pb = priorityRank[b.priority] ?? 9;
      if (pa !== pb) return pa - pb;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    // keep done at bottom for non-done views except when viewing done
    if (activeFilter !== 'done' && sortBy !== 'created') {
      copy.sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0));
    }
    return copy;
  }

  function getVisible() {
    return sortAssignments(assignments.filter(matchesFilter));
  }

  // ---------- Rendering ----------
  function render() {
    renderCounts();
    renderStats();
    renderSubjectChips();
    renderList();
    renderDetail();
    renderSubjectSuggestions();
  }

  function renderCounts() {
    const now = todayISO();
    const counts = { all: assignments.length, today: 0, upcoming: 0, overdue: 0, done: 0 };
    for (const a of assignments) {
      const delta = diffDays(a.due);
      if (a.status === 'done') counts.done++;
      else {
        if (delta === 0) counts.today++;
        if (delta !== null && delta > 0) counts.upcoming++;
        if (delta !== null && delta < 0) counts.overdue++;
      }
    }
    $('count-all').textContent = counts.all;
    $('count-today').textContent = counts.today;
    $('count-upcoming').textContent = counts.upcoming;
    $('count-overdue').textContent = counts.overdue;
    $('count-done').textContent = counts.done;
  }

  function renderStats() {
    const total = assignments.length;
    const done = assignments.filter(a => a.status === 'done').length;
    const inProgress = assignments.filter(a => a.status !== 'done').length;
    const week = assignments.filter(a => a.status !== 'done' && isThisWeek(a.due)).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    $('stat-week').textContent = week;
    $('stat-week-note').textContent = week === 0 ? 'Nothing due this week' : (week === 1 ? '1 assignment due this week' : `${week} assignments due this week`);

    $('stat-progress').textContent = inProgress;
    $('stat-progress-note').textContent = inProgress === 0 ? "You're all caught up" : (inProgress === 1 ? '1 assignment to finish' : `${inProgress} assignments to finish`);

    $('stat-completion').textContent = pct + '%';
    $('progress-fill').style.width = pct + '%';
  }

  function renderSubjectChips() {
    const container = $('subject-chips');
    const subjects = Array.from(new Set(assignments.map(a => (a.subject || '').trim()).filter(Boolean)))
      .sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    if (subjects.length === 0) { container.innerHTML = ''; return; }
    const allActive = activeSubject === 'all';
    let html = `<button class="chip ${allActive ? 'active' : ''}" data-subject="all">All subjects</button>`;
    for (const s of subjects) {
      const active = activeSubject.toLowerCase() === s.toLowerCase();
      html += `<button class="chip ${active ? 'active' : ''}" data-subject="${escapeHtml(s)}">${escapeHtml(s)}</button>`;
    }
    container.innerHTML = html;
    qsa('.chip', container).forEach(btn => {
      btn.addEventListener('click', () => {
        activeSubject = btn.dataset.subject;
        renderSubjectChips();
        renderList();
        updateListHeader();
      });
    });
  }

  function updateListHeader() {
    const titles = { all: 'All assignments', today: 'Due today', upcoming: 'Upcoming', overdue: 'Overdue', done: 'Completed' };
    $('list-title').textContent = titles[activeFilter] || 'Assignments';
    const visible = getVisible();
    $('list-sub').textContent = visible.length === 1 ? '1 item' : `${visible.length} items`;
  }

  function renderList() {
    const list = $('assignment-list');
    const visible = getVisible();
    updateListHeader();

    if (visible.length === 0) {
      const msg = emptyMessage();
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 4h6l4 4v12H8z"/><path d="M14 4v4h4"/><path d="M10.5 13.5 12 15l3-3.5"/></svg>
          </div>
          <h3>${escapeHtml(msg.title)}</h3>
          <p>${escapeHtml(msg.body)}</p>
        </div>`;
      return;
    }

    list.innerHTML = visible.map((a, i) => cardHTML(a, i)).join('');

    qsa('.assignment-card', list).forEach(card => {
      const id = card.dataset.id;
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-action]')) return;
        selectAssignment(id);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectAssignment(id); }
      });
    });

    qsa('[data-action="toggle"]', list).forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDone(btn.dataset.id);
      });
    });

    qsa('[data-action="focus"]', list).forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setFocusTask(btn.dataset.id);
        toast('Focus set on this assignment.', 'info');
      });
    });
  }

  function emptyMessage() {
    if (searchQuery.trim()) return { title: 'No matches', body: 'Try a different search or clear the current filter.' };
    switch (activeFilter) {
      case 'today': return { title: 'Nothing due today', body: "You're clear for today. A good moment to get ahead." };
      case 'upcoming': return { title: 'No upcoming assignments', body: 'When you add due dates, upcoming work will show up here.' };
      case 'overdue': return { title: 'No overdue assignments', body: "Nice work — nothing is past due." };
      case 'done': return { title: 'No completed assignments yet', body: 'Finish an assignment and it will appear here.' };
      default: return { title: 'No assignments yet', body: 'Add your first class assignment and keep everything in one calm place.' };
    }
  }

  function cardHTML(a, index) {
    const due = formatDue(a.due);
    const isDone = a.status === 'done';
    const dueClass = isDone ? 'done' : due.className;
    const dueText = isDone ? (a.due ? `Completed · ${parseISO(a.due).toLocaleDateString(undefined,{month:'short',day:'numeric'})}` : 'Completed') : due.text;
    const selected = a.id === selectedId ? 'selected' : '';
    const doneClass = isDone ? 'done' : '';
    const delay = Math.min(index * 30, 240);
    const safeTitle = escapeHtml(a.title || 'Untitled assignment');
    const safeSubject = escapeHtml(a.subject || '');
    const prio = a.priority || 'medium';

    return `
      <article class="assignment-card ${selected} ${doneClass}" data-id="${a.id}" tabindex="0" style="animation-delay:${delay}ms">
        <button class="check ${isDone ? 'checked' : ''}" data-action="toggle" data-id="${a.id}" aria-label="${isDone ? 'Mark as not done' : 'Mark as done'}" title="${isDone ? 'Mark as not done' : 'Mark as done'}">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m5 12 4.2 4.2L19 6.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <div class="card-main">
          <div class="card-title-row">
            <div class="card-title">${safeTitle}</div>
          </div>
          <div class="card-meta">
            ${safeSubject ? `<span class="badge badge-subject">${safeSubject}</span>` : `<span class="badge badge-subject">No subject</span>`}
            <span class="badge badge-due ${dueClass}">${escapeHtml(dueText)}</span>
          </div>
          <div class="card-actions">
            <button class="mini-btn" data-action="focus" data-id="${a.id}" title="Set as focus task">Focus</button>
          </div>
        </div>
        <div class="priority-pill priority-${prio}">${prio}</div>
      </article>`;
  }

  // ---------- Detail ----------
  function renderDetail() {
    const a = assignments.find(x => x.id === selectedId);
    const empty = $('detail-empty');
    const form = $('detail-form');
    const actions = $('detail-actions');
    if (!a) {
      empty.style.display = 'block';
      form.style.display = 'none';
      actions.style.display = 'none';
      return;
    }
    empty.style.display = 'none';
    form.style.display = 'flex';
    actions.style.display = 'flex';

    // only update values if not actively typing in that field? simpler: only when different and not focused
    setIfIdle('f-title', a.title || '');
    setIfIdle('f-subject', a.subject || '');
    setIfIdle('f-due', a.due || '');
    setIfIdle('f-priority', a.priority || 'medium');
    setIfIdle('f-status', a.status || 'todo');
    setIfIdle('f-notes', a.notes || '');

    $('btn-mark-done').textContent = a.status === 'done' ? 'Mark as to do' : 'Mark as done';
  }

  function setIfIdle(id, value) {
    const el = $(id);
    if (!el) return;
    if (document.activeElement === el) return;
    if (el.value !== value) el.value = value;
  }

  function selectAssignment(id) {
    selectedId = id;
    renderList();
    renderDetail();
  }

  function getSelected() {
    return assignments.find(a => a.id === selectedId) || null;
  }

  function updateSelected(patch) {
    const a = getSelected();
    if (!a) return;
    Object.assign(a, patch, { updatedAt: Date.now() });
    scheduleSave();
    renderCounts();
    renderStats();
    renderSubjectChips();
    // update the single card in place for smoother typing feel
    renderList();
    // keep detail as-is (focused fields not overwritten)
    $('btn-mark-done').textContent = a.status === 'done' ? 'Mark as to do' : 'Mark as done';
    syncFocusLabel();
  }

  function toggleDone(id) {
    const a = assignments.find(x => x.id === id);
    if (!a) return;
    const newStatus = a.status === 'done' ? 'todo' : 'done';
    a.status = newStatus;
    a.updatedAt = Date.now();
    if (selectedId === id) {
      const statusEl = $('f-status');
      if (statusEl && document.activeElement !== statusEl) statusEl.value = newStatus;
      $('btn-mark-done').textContent = newStatus === 'done' ? 'Mark as to do' : 'Mark as done';
    }
    persist();
    setSaveState('saved');
    renderCounts();
    renderStats();
    renderList();
    renderDetail();
    syncFocusLabel();
    toast(newStatus === 'done' ? 'Assignment completed.' : 'Assignment reopened.', 'success');
  }

  function deleteSelected() {
    const a = getSelected();
    if (!a) return;
    const name = a.title || 'Assignment';
    const ok = confirm(`Delete "${name}"? This can't be undone.`);
    if (!ok) return;
    assignments = assignments.filter(x => x.id !== a.id);
    if (focusState.taskId === a.id) { focusState.taskId = null; persistFocus(); syncFocusLabel(); }
    const visible = getVisible();
    selectedId = visible.length ? visible[0].id : (assignments[0] ? assignments[0].id : null);
    persist();
    setSaveState('saved');
    render();
    toast('Assignment deleted.', 'info');
  }

  function renderSubjectSuggestions() {
    const dl = $('subject-suggestions');
    const subjects = Array.from(new Set(assignments.map(a => (a.subject || '').trim()).filter(Boolean)))
      .sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    dl.innerHTML = subjects.map(s => `<option value="${escapeHtml(s)}"></option>`).join('');
  }
  // ---------- New assignment modal ----------
  function openModal() {
    $('modal-overlay').classList.add('show');
    $('modal-overlay').setAttribute('aria-hidden', 'false');
    $('n-title').value = '';
    $('n-subject').value = '';
    $('n-due').value = '';
    $('n-priority').value = 'medium';
    $('n-status').value = 'todo';
    $('n-notes').value = '';
    setTimeout(() => $('n-title').focus(), 60);
  }
  function closeModal() {
    $('modal-overlay').classList.remove('show');
    $('modal-overlay').setAttribute('aria-hidden', 'true');
  }

  function createAssignment(data) {
    const a = {
      id: uid(),
      title: data.title.trim(),
      subject: (data.subject || '').trim(),
      due: data.due || '',
      priority: data.priority || 'medium',
      status: data.status || 'todo',
      notes: (data.notes || '').trim(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    assignments.unshift(a);
    selectedId = a.id;
    persist();
    setSaveState('saved');
    render();
    toast('Assignment added.', 'success');
  }

  // ---------- Focus timer ----------
  const DEFAULT_FOCUS = 25 * 60;
  const DEFAULT_BREAK = 5 * 60;
  let focusState = loadFocusState();
  let timerInterval = null;

  function loadFocusState() {
    try {
      const raw = localStorage.getItem(FOCUS_KEY);
      if (!raw) throw new Error('no');
      const p = JSON.parse(raw);
      return {
        mode: p.mode === 'break' ? 'break' : 'focus',
        remaining: Number.isFinite(p.remaining) ? p.remaining : DEFAULT_FOCUS,
        running: false, // never auto-run on launch
        taskId: p.taskId || null,
        totalFocusSeconds: Number.isFinite(p.totalFocusSeconds) ? p.totalFocusSeconds : 0,
        focusDate: p.focusDate || todayISO(),
        durations: { focus: DEFAULT_FOCUS, break: DEFAULT_BREAK }
      };
    } catch {
      return { mode: 'focus', remaining: DEFAULT_FOCUS, running: false, taskId: null, totalFocusSeconds: 0, focusDate: todayISO(), durations: { focus: DEFAULT_FOCUS, break: DEFAULT_BREAK } };
    }
  }
  function persistFocus() {
    localStorage.setItem(FOCUS_KEY, JSON.stringify({
      mode: focusState.mode,
      remaining: focusState.remaining,
      taskId: focusState.taskId,
      totalFocusSeconds: focusState.totalFocusSeconds,
      focusDate: focusState.focusDate
    }));
  }

  function ensureFocusDate() {
    const t = todayISO();
    if (focusState.focusDate !== t) {
      focusState.focusDate = t;
      focusState.totalFocusSeconds = 0;
      persistFocus();
    }
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function renderTimer() {
    ensureFocusDate();
    $('timer-time').textContent = formatTime(focusState.remaining);
    $('timer-state').textContent = focusState.running
      ? (focusState.mode === 'focus' ? 'Focusing...' : 'On a break...')
      : (focusState.mode === 'focus' ? 'Ready to focus' : 'Break time');
    $('timer-toggle').textContent = focusState.running ? 'Pause' : 'Start';
    $('focus-mode-label').textContent = focusState.mode === 'focus' ? '25 / 5' : 'Break';
    $('timer-mode').textContent = focusState.mode === 'focus' ? 'Break' : 'Focus';

    const total = focusState.mode === 'focus' ? focusState.durations.focus : focusState.durations.break;
    const progress = total > 0 ? (total - focusState.remaining) / total : 0;
    const circ = 2 * Math.PI * 52;
    $('ring-progress').style.strokeDasharray = String(circ);
    $('ring-progress').style.strokeDashoffset = String(circ * (1 - clamp(progress, 0, 1)));

    // focus stat
    const mins = Math.floor(focusState.totalFocusSeconds / 60);
    $('stat-focus').textContent = mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h ${mins%60}m`;
    $('stat-focus-note').textContent = focusState.totalFocusSeconds > 0
      ? (focusState.running && focusState.mode === 'focus' ? 'Focus sprint in progress' : 'Nice momentum today')
      : 'Start a sprint to build momentum';

    syncFocusLabel();
  }

  function syncFocusLabel() {
    const el = $('focus-task');
    const a = focusState.taskId ? assignments.find(x => x.id === focusState.taskId) : null;
    if (a) {
      el.textContent = `Focusing on: ${a.title}`;
      el.title = a.title;
    } else {
      el.textContent = 'Pick an assignment to focus on';
      el.title = '';
    }
  }

  function setFocusTask(id) {
    focusState.taskId = id;
    persistFocus();
    syncFocusLabel();
    // if detail shows this, no-op; but nice to highlight
    if (id && selectedId !== id) {
      // don't force navigation; just keep it
    }
  }

  function tickTimer() {
    if (!focusState.running) return;
    focusState.remaining -= 1;
    if (focusState.mode === 'focus') {
      ensureFocusDate();
      focusState.totalFocusSeconds += 1;
    }
    if (focusState.remaining <= 0) {
      focusState.remaining = 0;
      if (focusState.mode === 'focus') {
        // complete focus session
        focusState.mode = 'break';
        focusState.remaining = focusState.durations.break;
        focusState.running = false;
        persistFocus();
        stopTimerInterval();
        renderTimer();
        toast('Focus sprint complete. Time for a break!', 'success');
        pulseTitle('Break time');
        return;
      } else {
        focusState.mode = 'focus';
        focusState.remaining = focusState.durations.focus;
        focusState.running = false;
        persistFocus();
        stopTimerInterval();
        renderTimer();
        toast('Break over. Ready for another sprint?', 'info');
        pulseTitle('Ready to focus');
        return;
      }
    }
    // persist every 15s to avoid excessive writes
    if (focusState.remaining % 15 === 0) persistFocus();
    renderTimer();
  }

  function startTimerInterval() {
    stopTimerInterval();
    timerInterval = setInterval(tickTimer, 1000);
  }
  function stopTimerInterval() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  function toggleTimer() {
    focusState.running = !focusState.running;
    if (focusState.running) startTimerInterval();
    else { stopTimerInterval(); persistFocus(); }
    renderTimer();
  }
  function resetTimer() {
    focusState.running = false;
    stopTimerInterval();
    focusState.remaining = focusState.mode === 'focus' ? focusState.durations.focus : focusState.durations.break;
    persistFocus();
    renderTimer();
  }
  function switchMode() {
    focusState.running = false;
    stopTimerInterval();
    focusState.mode = focusState.mode === 'focus' ? 'break' : 'focus';
    focusState.remaining = focusState.mode === 'focus' ? focusState.durations.focus : focusState.durations.break;
    persistFocus();
    renderTimer();
  }

  function pulseTitle(text) {
    const base = 'Nord Assignments';
    document.title = `${text} — ${base}`;
    setTimeout(() => { document.title = base; }, 4000);
  }
  // ---------- Events / wiring ----------
  function wire() {
    // greeting
    const h = new Date().getHours();
    $('greeting').textContent = h < 12 ? 'Good morning' : (h < 18 ? 'Good afternoon' : 'Good evening');

    // nav filters
    qsa('.nav-item[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        qsa('.nav-item[data-filter]').forEach(b => b.classList.toggle('active', b === btn));
        activeFilter = btn.dataset.filter;
        renderList();
      });
    });

    // search
    $('search').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderList();
    });

    // sort
    $('sort').addEventListener('change', (e) => { sortBy = e.target.value; renderList(); });

    // new buttons
    $('btn-new').addEventListener('click', openModal);
    $('btn-new-empty').addEventListener('click', openModal);
    $('modal-close').addEventListener('click', closeModal);
    $('modal-cancel').addEventListener('click', closeModal);
    $('modal-overlay').addEventListener('click', (e) => { if (e.target === $('modal-overlay')) closeModal(); });

    // new form
    $('new-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('n-title').value.trim();
      if (!title) { $('n-title').focus(); return; }
      createAssignment({
        title,
        subject: $('n-subject').value,
        due: $('n-due').value,
        priority: $('n-priority').value,
        status: $('n-status').value,
        notes: $('n-notes').value
      });
      closeModal();
    });

    // detail form
    $('f-title').addEventListener('input', (e) => updateSelected({ title: e.target.value }));
    $('f-subject').addEventListener('input', (e) => updateSelected({ subject: e.target.value.trimStart() }));
    $('f-due').addEventListener('change', (e) => updateSelected({ due: e.target.value }));
    $('f-priority').addEventListener('change', (e) => updateSelected({ priority: e.target.value }));
    $('f-status').addEventListener('change', (e) => updateSelected({ status: e.target.value }));
    $('f-notes').addEventListener('input', (e) => updateSelected({ notes: e.target.value }));

    $('btn-delete').addEventListener('click', deleteSelected);
    $('btn-mark-done').addEventListener('click', () => { const a = getSelected(); if (a) toggleDone(a.id); });
    $('btn-focus-task').addEventListener('click', () => {
      const a = getSelected();
      if (!a) return;
      setFocusTask(a.id);
      toast('Focus set on this assignment.', 'info');
    });

    // timer
    $('timer-toggle').addEventListener('click', toggleTimer);
    $('timer-reset').addEventListener('click', resetTimer);
    $('timer-mode').addEventListener('click', switchMode);

    // keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault(); openModal();
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault(); $('search').focus(); $('search').select();
      }
      if (e.key === 'Escape') {
        if ($('modal-overlay').classList.contains('show')) closeModal();
        else if (document.activeElement === $('search')) { $('search').value = ''; searchQuery = ''; renderList(); $('search').blur(); }
      }
      if (mod && e.key.toLowerCase() === 'f' && !e.shiftKey && !e.altKey) {
        // allow default browser find? no, use for focus timer toggle only when not in input
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (!['INPUT','TEXTAREA','SELECT'].includes(tag)) {
          e.preventDefault(); toggleTimer();
        }
      }
    });

    window.addEventListener('beforeunload', () => { flushSave(); persistFocus(); });
  }

  // ---------- Init ----------
  function init() {
    // ensure selected id is valid
    if (selectedId && !assignments.find(a => a.id === selectedId)) {
      selectedId = assignments.length ? assignments[0].id : null;
    }
    wire();
    render();
    renderTimer();
    // gentle entrance
    document.body.classList.add('ready');
    // default due date for new form = today? leave empty
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();

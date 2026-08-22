/* =========================================================================
   LightNovel Tracker — logique
   Persistance : localStorage. Aucun backend.
   ========================================================================= */
(function () {
  'use strict';

  const STORAGE_KEY = 'lightnovel-tracker:data:v1';

  /* ---------- Theme toggle ---------- */
  (function initTheme() {
    const t = document.querySelector('[data-theme-toggle]');
    const root = document.documentElement;
    let mode = matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
    root.setAttribute('data-theme', mode);

    function setIcon(m) {
      t &&
        (t.innerHTML =
          m === 'dark'
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>');
      t && t.setAttribute('aria-label', 'Passer en mode ' + (m === 'dark' ? 'clair' : 'sombre'));
    }
    setIcon(mode);

    t &&
      t.addEventListener('click', () => {
        mode = mode === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', mode);
        setIcon(mode);
      });
  })();

  /* ---------- State ---------- */
  let novels = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data
        .filter((n) => n && typeof n === 'object' && n.title)
        .map(normalize);
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(novels));
    } catch {
      toast('Impossible d’enregistrer localement');
    }
  }

  function normalize(n) {
    return {
      id: n.id || uid(),
      title: String(n.title).trim(),
      totalVolumes: toInt(n.totalVolumes, 0),
      totalChapters: toInt(n.totalChapters, 0),
      chaptersRead: toInt(n.chaptersRead, 0),
      updatedAt: n.updatedAt || Date.now(),
    };
  }

  function toInt(v, fallback) {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function uid() {
    return 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Progress ---------- */
  function percent(n) {
    if (n.totalChapters <= 0) return 0;
    return Math.min(100, Math.round((n.chaptersRead / n.totalChapters) * 100));
  }

  /* ---------- DOM refs ---------- */
  const $ = (sel) => document.querySelector(sel);
  const listEl = $('#novel-list');
  const emptyEl = $('#empty-state');
  const formEl = $('#novel-form');
  const searchEl = $('#search');
  const sortEl = $('#sort');
  const formTitleEl = $('#form-title');
  const submitBtn = $('#btn-submit');
  const cancelBtn = $('#btn-cancel');
  const idInput = $('#novel-id');

  let editingId = null;

  /* ---------- Rendering ---------- */
  function currentList() {
    let out = novels.slice();
    const q = searchEl.value.trim().toLowerCase();
    if (q) out = out.filter((n) => n.title.toLowerCase().includes(q));

    const by = sortEl.value;
    out.sort((a, b) => {
      switch (by) {
        case 'title':
          return a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
        case 'progress-asc':
          return percent(a) - percent(b);
        case 'progress-desc':
          return percent(b) - percent(a);
        default:
          return b.updatedAt - a.updatedAt;
      }
    });
    return out;
  }

  function render() {
    const items = currentList();
    listEl.innerHTML = '';

    if (items.length === 0) {
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
      const frag = document.createDocumentFragment();
      items.forEach((n) => frag.appendChild(card(n)));
      listEl.appendChild(frag);
    }
    renderStats();
  }

  function card(n) {
    const p = percent(n);
    const complete = p >= 100;
    const li = document.createElement('li');
    li.className = 'novel-card';
    li.dataset.id = n.id;
    li.innerHTML = `
      <div class="card-head">
        <div class="card-title-block">
          <h3 class="card-title"></h3>
          <p class="card-meta"></p>
        </div>
        <div class="card-actions">
          <button type="button" class="card-btn" data-act="edit" aria-label="Modifier ${escAttr(n.title)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
          </button>
          <button type="button" class="card-btn danger" data-act="delete" aria-label="Supprimer ${escAttr(n.title)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6"/></svg>
          </button>
        </div>
      </div>
      <div class="progress-block">
        <div class="progress-row">
          <span class="progress-label">Chapitres lus</span>
          <span class="progress-value"></span>
        </div>
        <div class="progress-track"><div class="progress-fill"></div></div>
      </div>
      <div class="quick-update">
        <span class="quick-label">Mettre à jour</span>
        <div class="quick-stepper">
          <button type="button" class="step-btn" data-act="dec" aria-label="Moins un chapitre">−</button>
          <input type="number" class="step-input" min="0" inputmode="numeric" />
          <button type="button" class="step-btn" data-act="inc" aria-label="Plus un chapitre">+</button>
        </div>
      </div>
    `;

    // title + meta
    li.querySelector('.card-title').textContent = n.title;
    const meta = li.querySelector('.card-meta');
    const vol = n.totalVolumes > 0 ? `${n.totalVolumes} volume${n.totalVolumes > 1 ? 's' : ''}` : '';
    const ch = n.totalChapters > 0 ? `${n.totalChapters} chapitres` : 'total inconnu';
    meta.textContent = complete ? '' : [vol, ch].filter(Boolean).join(' · ');

    if (complete) {
      const badge = document.createElement('span');
      badge.className = 'badge-complete';
      badge.textContent = 'Terminé';
      li.querySelector('.card-title-block').appendChild(badge);
    }

    // progress value
    const pv = li.querySelector('.progress-value');
    pv.textContent = `${n.chaptersRead} / ${n.totalChapters > 0 ? n.totalChapters : '?'} · ${p}%`;

    const fill = li.querySelector('.progress-fill');
    fill.style.width = p + '%';
    if (complete) fill.classList.add('complete');

    // stepper
    const input = li.querySelector('.step-input');
    input.value = n.chaptersRead;
    input.max = n.totalChapters > 0 ? n.totalChapters : '';
    li.querySelector('[data-act="dec"]').disabled = n.chaptersRead <= 0;
    li.querySelector('[data-act="inc"]').disabled =
      n.totalChapters > 0 && n.chaptersRead >= n.totalChapters;

    return li;
  }

  function renderStats() {
    const count = novels.length;
    const read = novels.reduce((s, n) => s + n.chaptersRead, 0);
    const avg = count
      ? Math.round(novels.reduce((s, n) => s + percent(n), 0) / count)
      : 0;
    $('#stat-titres').textContent = count;
    $('#stat-lus').textContent = read;
    $('#stat-moyenne').textContent = avg + '%';
  }

  /* ---------- Events: list (event delegation) ---------- */
  listEl.addEventListener('click', (e) => {
    const card = e.target.closest('.novel-card');
    if (!card) return;
    const id = card.dataset.id;
    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'edit') startEdit(id);
    else if (act === 'delete') confirmDelete(id);
    else if (act === 'inc') updateRead(id, +1);
    else if (act === 'dec') updateRead(id, -1);
  });

  // stepper input: commit on blur / Enter
  listEl.addEventListener('change', (e) => {
    if (!e.target.classList.contains('step-input')) return;
    const card = e.target.closest('.novel-card');
    if (!card) return;
    const n = novels.find((x) => x.id === card.dataset.id);
    if (!n) return;
    const val = Math.max(0, toInt(e.target.value, 0));
    setRead(n, val);
  });
  listEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.classList.contains('step-input')) return;
    e.preventDefault();
    e.target.blur();
  });

  function updateRead(id, delta) {
    const n = novels.find((x) => x.id === id);
    if (!n) return;
    setRead(n, n.chaptersRead + delta);
  }

  function setRead(n, value) {
    let next = Math.max(0, toInt(value, 0));
    if (n.totalChapters > 0) next = Math.min(next, n.totalChapters);
    if (next === n.chaptersRead) {
      render();
      return;
    }
    n.chaptersRead = next;
    n.updatedAt = Date.now();
    save();
    render();
    if (percent(n) >= 100) toast(`« ${n.title} » terminé !`);
  }

  /* ---------- Form (add / edit) ---------- */
  const fields = {
    titre: $('#f-titre'),
    volumes: $('#f-volumes'),
    chapitres: $('#f-chapitres'),
    lus: $('#f-lus'),
  };

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate()) return;

    const data = {
      title: fields.titre.value.trim(),
      totalVolumes: toInt(fields.volumes.value, 0),
      totalChapters: toInt(fields.chapitres.value, 0),
      chaptersRead: toInt(fields.lus.value, 0),
    };

    if (editingId) {
      const n = novels.find((x) => x.id === editingId);
      Object.assign(n, data, { updatedAt: Date.now() });
      novels = novels.map((x) => (x.id === editingId ? n : x));
      toast('Titre modifié');
    } else {
      novels.unshift(normalize({ ...data, id: uid(), updatedAt: Date.now() }));
      toast('Titre ajouté');
    }
    save();
    resetForm();
    render();
  });

  cancelBtn.addEventListener('click', resetForm);

  function startEdit(id) {
    const n = novels.find((x) => x.id === id);
    if (!n) return;
    editingId = id;
    idInput.value = id;
    fields.titre.value = n.title;
    fields.volumes.value = n.totalVolumes || '';
    fields.chapitres.value = n.totalChapters || '';
    fields.lus.value = n.chaptersRead || '';
    formTitleEl.textContent = 'Modifier le titre';
    submitBtn.textContent = 'Enregistrer';
    cancelBtn.hidden = false;
    fields.titre.focus();
    document.querySelector('.form-panel').scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  function resetForm() {
    editingId = null;
    formEl.reset();
    idInput.value = '';
    formTitleEl.textContent = 'Ajouter un titre';
    submitBtn.textContent = 'Ajouter';
    cancelBtn.hidden = true;
    clearErrors();
  }

  function validate() {
    clearErrors();
    let ok = true;
    const titre = fields.titre.value.trim();
    if (!titre) {
      setError('f-titre', 'Le titre est obligatoire.');
      ok = false;
    }

    const total = toInt(fields.chapitres.value, 0);
    const read = toInt(fields.lus.value, 0);
    if (total > 0 && read > total) {
      setError('f-lus', `Le nombre lu ne peut pas dépasser ${total}.`);
      ok = false;
    }
    if (!ok) {
      const firstErr = document.querySelector('.field-error:not(:empty)');
      if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return ok;
  }

  function setError(fieldId, msg) {
    const el = document.querySelector(`[data-error-for="${fieldId}"]`);
    if (el) el.textContent = msg;
    const input = document.getElementById(fieldId);
    if (input) input.setAttribute('aria-invalid', 'true');
  }
  function clearErrors() {
    document.querySelectorAll('.field-error').forEach((e) => (e.textContent = ''));
    document.querySelectorAll('[aria-invalid]').forEach((i) =>
      i.removeAttribute('aria-invalid')
    );
  }

  /* ---------- Confirm delete ---------- */
  const dialog = $('#confirm-dialog');
  const confirmMsg = $('#confirm-message');
  let pendingDeleteId = null;

  function confirmDelete(id) {
    const n = novels.find((x) => x.id === id);
    if (!n) return;
    pendingDeleteId = id;
    confirmMsg.textContent = `Supprimer « ${n.title} » de votre liste ? Cette action est irréversible.`;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      // fallback browsers without <dialog>
      if (confirm(`Supprimer « ${n.title} » ?`)) doDelete();
    }
  }

  $('#confirm-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'default' && pendingDeleteId) {
      doDelete();
    }
    pendingDeleteId = null;
  });
  function doDelete() {
    if (!pendingDeleteId) return;
    const n = novels.find((x) => x.id === pendingDeleteId);
    novels = novels.filter((x) => x.id !== pendingDeleteId);
    if (editingId === pendingDeleteId) resetForm();
    save();
    render();
    if (n) toast(`« ${n.title} » supprimé`);
    pendingDeleteId = null;
  }

  /* ---------- Search / sort ---------- */
  searchEl.addEventListener('input', render);
  sortEl.addEventListener('change', render);

  /* ---------- Export / import ---------- */
  $('#btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(novels, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lightnovels-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('Liste exportée');
  });

  const importInput = $('#import-file');
  $('#btn-import').addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error('format');
        const imported = data.map(normalize);
        if (imported.length === 0) {
          toast('Aucun titre dans le fichier');
          return;
        }
        // fusion : on remplace les titres existants par titre
        const byTitle = new Map(novels.map((n) => [n.title.toLowerCase(), n]));
        imported.forEach((imp) => {
          const existing = byTitle.get(imp.title.toLowerCase());
          if (existing) {
            Object.assign(existing, imp, { id: existing.id, updatedAt: Date.now() });
          } else {
            novels.push(imp);
            byTitle.set(imp.title.toLowerCase(), imp);
          }
        });
        save();
        render();
        toast(`${imported.length} titre(s) importé(s)`);
      } catch {
        toast('Fichier invalide');
      }
    };
    reader.readAsText(file);
    importInput.value = '';
  });

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    clearTimeout(toastTimer);
    requestAnimationFrame(() => el.classList.add('show'));
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ---------- Helpers ---------- */
  function escAttr(s) {
    return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  /* ---------- Storage sync across tabs ---------- */
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      novels = load();
      render();
    }
  });

  /* ---------- Init ---------- */
  render();
})();

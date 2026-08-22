/* =========================================================================
   LightNovel Tracker — logique
   Modèle : un roman possède plusieurs volumes nommés.
   Chaque volume : { id, name, totalChapters, chaptersRead }.
   Les totaux et le % du roman sont dérivés des volumes.
   Persistance : localStorage. Aucun backend.
   ========================================================================= */
(function () {
  'use strict';

  const STORAGE_KEY = 'lightnovel-tracker:data:v2';
  const OLD_STORAGE_KEY = 'lightnovel-tracker:data:v1';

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
      let raw = localStorage.getItem(STORAGE_KEY);
      let migrated = false;
      if (!raw) {
        // migration depuis l'ancien schéma v1
        raw = localStorage.getItem(OLD_STORAGE_KEY);
        if (raw) migrated = true;
      }
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      const out = data
        .filter((n) => n && typeof n === 'object' && n.title)
        .map((n) => normalize(n, migrated));
      if (migrated) {
        // sauvegarde dans le nouveau format puis nettoyage de l'ancienne clé
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
          localStorage.removeItem(OLD_STORAGE_KEY);
        } catch {}
        setTimeout(() => toast('Anciennes données converties : renommez les volumes si besoin.'), 600);
      }
      return out;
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

  function normalize(n, fromMigration) {
    const id = n.id || uid();
    let volumes;

    if (Array.isArray(n.volumes)) {
      // nouveau format
      volumes = n.volumes.map((v) =>
        normalizeVolume(v, { id: v.id || vid() })
      );
    } else if (fromMigration || n.totalVolumes !== undefined || n.totalChapters !== undefined) {
      // migration depuis l'ancien format plat
      const totalVolumes = toInt(n.totalVolumes, 0);
      const totalChapters = toInt(n.totalChapters, 0);
      const chaptersRead = toInt(n.chaptersRead, 0);
      volumes = [];
      if (totalVolumes <= 1) {
        volumes.push({
          id: vid(),
          name: 'Volume 1 — progression importée',
          totalChapters,
          chaptersRead: Math.min(chaptersRead, totalChapters || chaptersRead),
        });
      } else {
        for (let i = 1; i <= totalVolumes; i++) {
          if (i === 1) {
            volumes.push({
              id: vid(),
              name: 'Volume 1 — progression importée',
              totalChapters,
              chaptersRead: Math.min(chaptersRead, totalChapters || chaptersRead),
            });
          } else {
            volumes.push({ id: vid(), name: 'Volume ' + i, totalChapters: 0, chaptersRead: 0 });
          }
        }
      }
    } else {
      volumes = [{ id: vid(), name: 'Volume 1', totalChapters: 0, chaptersRead: 0 }];
    }

    if (volumes.length === 0) {
      volumes = [{ id: vid(), name: 'Volume 1', totalChapters: 0, chaptersRead: 0 }];
    }

    return {
      id,
      title: String(n.title).trim(),
      volumes,
      updatedAt: n.updatedAt || Date.now(),
    };
  }

  function normalizeVolume(v, defaults) {
    const total = Math.max(0, toInt(v.totalChapters, 0));
    let read = Math.max(0, toInt(v.chaptersRead, 0));
    if (total > 0) read = Math.min(read, total); // si total inconnu (0), read autorisé tel quel
    return {
      id: defaults.id || vid(),
      name: String(v.name == null ? '' : v.name).trim(),
      totalChapters: total,
      chaptersRead: read,
    };
  }

  function toInt(v, fallback) {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function uid() {
    return 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function vid() {
    return 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- Derived totals ---------- */
  function totalChaptersOf(n) {
    return n.volumes.reduce((s, v) => s + v.totalChapters, 0);
  }
  function chaptersReadOf(n) {
    return n.volumes.reduce((s, v) => s + v.chaptersRead, 0);
  }
  function percent(n) {
    const total = totalChaptersOf(n);
    if (total <= 0) return 0;
    return Math.min(100, Math.round((chaptersReadOf(n) / total) * 100));
  }

  /* ---------- DOM refs ---------- */
  const $ = (sel) => document.querySelector(sel);
  const listEl = $('#novel-list');
  const emptyEl = $('#empty-state');
  const searchEl = $('#search');
  const sortEl = $('#sort');
  const btnOpenAdd = $('#btn-open-add');

  const NEW_ID = '__new__';
  let editingId = null; // null | NEW_ID | novel id
  const expandedIds = new Set(); // ids of cards showing their volumes

  /* ---------- Rendering list ---------- */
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

    const frag = document.createDocumentFragment();

    // draft "add novel" card, always shown first when active
    if (editingId === NEW_ID) {
      frag.appendChild(editCard(null));
    }

    if (items.length === 0 && editingId !== NEW_ID) {
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
      items.forEach((n) => {
        frag.appendChild(n.id === editingId ? editCard(n) : card(n));
      });
    }
    listEl.appendChild(frag);
    renderStats();
  }

  function card(n) {
    const p = percent(n);
    const complete = p >= 100 && totalChaptersOf(n) > 0;
    const expanded = expandedIds.has(n.id);
    const li = document.createElement('li');
    li.className = 'novel-card' + (expanded ? ' is-expanded' : '');
    li.dataset.id = n.id;

    const li_tpl = document.createElement('template');
    li_tpl.innerHTML = `
      <button type="button" class="card-expand-hit" data-act="toggle" aria-expanded="${expanded}">
        <div class="card-head">
          <div class="card-title-block">
            <h3 class="card-title"></h3>
            <p class="card-meta"></p>
          </div>
          <svg class="card-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </div>
        <div class="progress-block">
          <div class="progress-row">
            <span class="progress-label">Progression du roman</span>
            <span class="progress-value"></span>
          </div>
          <div class="progress-track"><div class="progress-fill"></div></div>
        </div>
      </button>
      <div class="card-actions">
        <button type="button" class="card-btn" data-act="edit" aria-label="Modifier le roman">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
        </button>
        <button type="button" class="card-btn danger" data-act="delete" aria-label="Supprimer le roman">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6"/></svg>
        </button>
      </div>
      <ul class="volume-list"></ul>
    `;
    li.appendChild(li_tpl.content);

    // title + meta
    li.querySelector('.card-title').textContent = n.title;
    const meta = li.querySelector('.card-meta');
    const volCount = n.volumes.length;
    const total = totalChaptersOf(n);
    meta.textContent = `${volCount} volume${volCount > 1 ? 's' : ''} · ${total > 0 ? total + ' chapitres' : 'total inconnu'}`;

    if (complete) {
      const badge = document.createElement('span');
      badge.className = 'badge-complete';
      badge.textContent = 'Terminé';
      li.querySelector('.card-title-block').appendChild(badge);
    }

    // progress value
    const read = chaptersReadOf(n);
    const pv = li.querySelector('.progress-value');
    pv.textContent = `${read} / ${total > 0 ? total : '?'} · ${p}%`;

    const fill = li.querySelector('.progress-fill');
    fill.style.width = p + '%';
    if (complete) fill.classList.add('complete');

    // volume rows (only need to build them if expanded, but build anyway so
    // toggling is instant; CSS handles the collapse)
    const volList = li.querySelector('.volume-list');
    n.volumes.forEach((v, idx) => volList.appendChild(volumeRow(n, v, idx)));

    return li;
  }

  function volumeRow(n, v, idx) {
    const total = v.totalChapters;
    const read = v.chaptersRead;
    const p = total > 0 ? Math.min(100, Math.round((read / total) * 100)) : 0;
    const complete = total > 0 && read >= total;

    const li = document.createElement('li');
    li.className = 'volume-row';
    li.dataset.vid = v.id;

    const tpl = document.createElement('template');
    tpl.innerHTML = `
      <div class="vol-head">
        <span class="vol-name"></span>
        <div class="vol-stepper">
          <button type="button" class="step-btn" data-act="vdec" aria-label="Moins un chapitre">−</button>
          <input type="number" class="step-input vol-read" min="0" inputmode="numeric" />
          <button type="button" class="step-btn" data-act="vinc" aria-label="Plus un chapitre">+</button>
        </div>
      </div>
      <div class="vol-progress">
        <span class="vol-progress-text"></span>
        <div class="progress-track vol-track"><div class="progress-fill vol-fill"></div></div>
      </div>
    `;
    li.appendChild(tpl.content);

    const nameEl = li.querySelector('.vol-name');
    nameEl.textContent = v.name || ('Volume ' + (idx + 1));
    if (complete) nameEl.classList.add('is-complete');

    const input = li.querySelector('.vol-read');
    input.value = read;
    input.max = total > 0 ? total : '';
    li.querySelector('[data-act="vdec"]').disabled = read <= 0;
    li.querySelector('[data-act="vinc"]').disabled = total > 0 && read >= total;

    const txt = li.querySelector('.vol-progress-text');
    txt.textContent = `${read} / ${total > 0 ? total : '?'}${total > 0 ? ' · ' + p + '%' : ''}`;
    li.querySelector('.vol-fill').style.width = p + '%';
    if (complete) li.querySelector('.vol-fill').classList.add('complete');

    return li;
  }

  function renderStats() {
    const count = novels.length;
    const read = novels.reduce((s, n) => s + chaptersReadOf(n), 0);
    const avg = count ? Math.round(novels.reduce((s, n) => s + percent(n), 0) / count) : 0;
    $('#stat-titres').textContent = count;
    $('#stat-lus').textContent = read;
    $('#stat-moyenne').textContent = avg + '%';
  }

  /* ---------- Events: list ---------- */
  listEl.addEventListener('click', (e) => {
    const card = e.target.closest('.novel-card');
    if (!card) return;
    const id = card.dataset.id;
    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'edit') startEdit(id);
    else if (act === 'delete') confirmDelete(id);
    else if (act === 'toggle') toggleVolumes(card, id);
    else if (act === 'vinc') updateVolRead(id, actEl.closest('.volume-row').dataset.vid, +1);
    else if (act === 'vdec') updateVolRead(id, actEl.closest('.volume-row').dataset.vid, -1);
    else if (act === 'save-inline') saveInline(card);
    else if (act === 'cancel-inline') { editingId = null; render(); }
    else if (act === 'add-vol-inline') addInlineVolumeRow(card);
    else if (act === 'remove-vol-inline') removeInlineVolumeRow(card, actEl);
  });

  listEl.addEventListener('change', (e) => {
    if (!e.target.classList.contains('vol-read')) return;
    const card = e.target.closest('.novel-card');
    if (!card) return;
    const n = novels.find((x) => x.id === card.dataset.id);
    if (!n) return;
    const v = n.volumes.find((x) => x.id === e.target.closest('.volume-row').dataset.vid);
    if (!v) return;
    setVolRead(n, v, toInt(e.target.value, 0));
  });
  listEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.classList.contains('vol-read')) return;
    e.preventDefault();
    e.target.blur();
  });

  function toggleVolumes(card, id) {
    const expanding = !card.classList.contains('is-expanded');
    card.classList.toggle('is-expanded', expanding);
    const toggle = card.querySelector('[data-act="toggle"]');
    if (toggle) toggle.setAttribute('aria-expanded', String(expanding));
    if (expanding) expandedIds.add(id);
    else expandedIds.delete(id);
  }

  function updateVolRead(novelId, volumeId, delta) {
    const n = novels.find((x) => x.id === novelId);
    if (!n) return;
    const v = n.volumes.find((x) => x.id === volumeId);
    if (!v) return;
    setVolRead(n, v, v.chaptersRead + delta);
  }

  function setVolRead(n, v, value) {
    let next = Math.max(0, toInt(value, 0));
    if (v.totalChapters > 0) next = Math.min(next, v.totalChapters);
    if (next === v.chaptersRead) {
      render();
      return;
    }
    v.chaptersRead = next;
    n.updatedAt = Date.now();
    save();
    render();
    if (percent(n) >= 100 && totalChaptersOf(n) > 0) toast(`« ${n.title} » terminé !`);
  }

  /* ---------- Inline add / edit (directly on the card) ---------- */
  btnOpenAdd.addEventListener('click', () => {
    editingId = NEW_ID;
    render();
    const el = listEl.querySelector('.novel-card--edit');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.querySelector('.edit-title').focus();
    }
  });

  function startEdit(id) {
    const n = novels.find((x) => x.id === id);
    if (!n) return;
    editingId = id;
    render();
    const el = listEl.querySelector(`.novel-card--edit[data-id="${id}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      el.querySelector('.edit-title').focus();
    }
  }

  function editCard(n) {
    const li = document.createElement('li');
    li.className = 'novel-card novel-card--edit';
    if (n) li.dataset.id = n.id;

    const tpl = document.createElement('template');
    tpl.innerHTML = `
      <div class="field">
        <label>Titre du light novel</label>
        <input type="text" class="edit-title" placeholder="Ex. Mushoku Tensei" autocomplete="off" />
        <span class="field-error" data-error="title"></span>
      </div>
      <div class="volumes-divider">
        <span class="volumes-divider-label">Volumes</span>
      </div>
      <div class="volume-rows-edit"></div>
      <button type="button" class="btn btn-ghost btn-block" data-act="add-vol-inline">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        Ajouter un volume
      </button>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-act="save-inline"></button>
        <button type="button" class="btn btn-ghost" data-act="cancel-inline">Annuler</button>
      </div>
    `;
    li.appendChild(tpl.content);

    li.querySelector('.edit-title').value = n ? n.title : '';
    li.querySelector('[data-act="save-inline"]').textContent = n ? 'Enregistrer' : 'Ajouter';

    const rowsWrap = li.querySelector('.volume-rows-edit');
    const vols = n
      ? n.volumes.map((v) => ({ id: v.id, name: v.name, totalChapters: v.totalChapters, chaptersRead: v.chaptersRead }))
      : [{ id: '', name: 'Volume 1', totalChapters: 0, chaptersRead: 0 }];
    vols.forEach((v, i) => rowsWrap.appendChild(volumeFormRow(v, i)));

    return li;
  }

  function volumeFormRow(v, idx) {
    const row = document.createElement('div');
    row.className = 'volume-row-form';
    row.dataset.vid = v.id || '';
    const tpl = document.createElement('template');
    tpl.innerHTML = `
      <div class="v-row-head">
        <span class="v-row-label"></span>
        <button type="button" class="v-remove" data-act="remove-vol-inline" aria-label="Supprimer ce volume">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="field v-field-name">
        <label>Nom du volume</label>
        <input type="text" class="v-name" placeholder="Ex. Volume 1 — L’Apprenti" />
      </div>
      <div class="field-row v-row-num">
        <div class="field">
          <label>Chapitres (total)</label>
          <input type="number" class="v-total" min="0" inputmode="numeric" />
        </div>
        <div class="field">
          <label>Chapitres lus</label>
          <input type="number" class="v-read" min="0" inputmode="numeric" />
          <span class="field-error" data-error="read"></span>
        </div>
      </div>
    `;
    row.appendChild(tpl.content);
    row.querySelector('.v-row-label').textContent = 'Volume ' + (idx + 1);
    row.querySelector('.v-name').value = v.name || '';
    row.querySelector('.v-total').value = v.totalChapters || '';
    row.querySelector('.v-read').value = v.chaptersRead || '';
    return row;
  }

  function renumberInlineVolumes(card) {
    Array.from(card.querySelectorAll('.volume-row-form')).forEach((row, i) => {
      row.querySelector('.v-row-label').textContent = 'Volume ' + (i + 1);
    });
  }

  function addInlineVolumeRow(card) {
    const wrap = card.querySelector('.volume-rows-edit');
    const idx = wrap.querySelectorAll('.volume-row-form').length;
    wrap.appendChild(volumeFormRow({ id: '', name: '', totalChapters: 0, chaptersRead: 0 }, idx));
    renumberInlineVolumes(card);
    wrap.lastElementChild.querySelector('.v-name').focus();
  }

  function removeInlineVolumeRow(card, btn) {
    const wrap = card.querySelector('.volume-rows-edit');
    const rows = wrap.querySelectorAll('.volume-row-form');
    if (rows.length <= 1) {
      toast('Au moins un volume est requis.');
      return;
    }
    btn.closest('.volume-row-form').remove();
    renumberInlineVolumes(card);
  }

  function validateInline(card) {
    let ok = true;
    const titleInput = card.querySelector('.edit-title');
    const titleErr = card.querySelector('[data-error="title"]');
    titleInput.removeAttribute('aria-invalid');
    if (titleErr) titleErr.textContent = '';
    if (!titleInput.value.trim()) {
      titleInput.setAttribute('aria-invalid', 'true');
      if (titleErr) titleErr.textContent = 'Le titre est obligatoire.';
      ok = false;
    }
    card.querySelectorAll('.volume-row-form').forEach((row) => {
      const readInput = row.querySelector('.v-read');
      const readErr = row.querySelector('[data-error="read"]');
      readInput.removeAttribute('aria-invalid');
      if (readErr) readErr.textContent = '';
      const total = toInt(row.querySelector('.v-total').value, 0);
      const read = toInt(readInput.value, 0);
      if (total > 0 && read > total) {
        readInput.setAttribute('aria-invalid', 'true');
        if (readErr) readErr.textContent = `Lu ne peut pas dépasser ${total}.`;
        ok = false;
      }
    });
    return ok;
  }

  function saveInline(card) {
    if (!validateInline(card)) return;
    const title = card.querySelector('.edit-title').value.trim();
    const volumes = Array.from(card.querySelectorAll('.volume-row-form')).map((row) => ({
      id: row.dataset.vid || '',
      name: row.querySelector('.v-name').value.trim(),
      totalChapters: toInt(row.querySelector('.v-total').value, 0),
      chaptersRead: toInt(row.querySelector('.v-read').value, 0),
    }));
    const cleanVolumes = volumes.map((v) => normalizeVolume(v, { id: v.id || vid() }));
    const finalVolumes = cleanVolumes.length
      ? cleanVolumes
      : [{ id: vid(), name: 'Volume 1', totalChapters: 0, chaptersRead: 0 }];

    if (editingId === NEW_ID) {
      const created = { id: uid(), title, volumes: finalVolumes, updatedAt: Date.now() };
      novels.unshift(created);
      expandedIds.add(created.id);
      toast('Roman ajouté');
    } else {
      const n = novels.find((x) => x.id === editingId);
      if (n) {
        n.title = title;
        n.volumes = finalVolumes;
        n.updatedAt = Date.now();
        toast('Roman modifié');
      }
    }
    editingId = null;
    save();
    render();
  }

  /* ---------- Confirm delete ---------- */
  const dialog = $('#confirm-dialog');
  const confirmMsg = $('#confirm-message');
  let pendingDeleteId = null;

  function confirmDelete(id) {
    const n = novels.find((x) => x.id === id);
    if (!n) return;
    pendingDeleteId = id;
    confirmMsg.textContent = `Supprimer « ${n.title} » et ses ${n.volumes.length} volume(s) ? Cette action est irréversible.`;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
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
    if (editingId === pendingDeleteId) editingId = null;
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
    const blob = new Blob([JSON.stringify(novels, null, 2)], { type: 'application/json' });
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
        const imported = data.map((n) => normalize(n, !Array.isArray(n.volumes)));
        if (imported.length === 0) {
          toast('Aucun titre dans le fichier');
          return;
        }
        const byTitle = new Map(novels.map((n) => [n.title.toLowerCase(), n]));
        imported.forEach((imp) => {
          const existing = byTitle.get(imp.title.toLowerCase());
          if (existing) {
            Object.assign(existing, { title: imp.title, volumes: imp.volumes, updatedAt: Date.now() });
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
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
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
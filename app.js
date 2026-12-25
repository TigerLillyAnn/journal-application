const GH_OWNER = 'TigerLillyAnn';
const GH_REPO = 'journal-backend-secure';
const GH_PATH = 'stories.json';

let githubSha = null;
const photoUrlCache = new Map();

const STORAGE_KEY = 'blue_journal_stories_v1';
const DRAFT_KEY = 'blue_journal_draft_v1';
const CATEGORIES = ['All', 'Family', 'Work', 'Travel', 'Memories', 'Everyday', 'Other'];

let stories = [];
let editingId = null;
let currentPhoto = '';
let activeCategory = 'All';
let activeTag = '';
let directoryGroup = 'all';
let activeModalStoryId = null;
let recognition = null;
let isDictating = false;

const tabFeed = document.getElementById('tabFeed');
const tabDirectory = document.getElementById('tabDirectory');
const feedView = document.getElementById('feedView');
const directoryView = document.getElementById('directoryView');
const saveIndicator = document.getElementById('saveIndicator');

const storyForm = document.getElementById('storyForm');
const composerHeading = document.getElementById('composerHeading');
const draftBadge = document.getElementById('draftBadge');
const clearDraftBtn = document.getElementById('clearDraftBtn');
const storyTitle = document.getElementById('storyTitle');
const storyDate = document.getElementById('storyDate');
const storyCategory = document.getElementById('storyCategory');
const storyTags = document.getElementById('storyTags');
const storyBody = document.getElementById('storyBody');
const photoInput = document.getElementById('photoInput');
const photoPreviewWrap = document.getElementById('photoPreviewWrap');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const removePhotoBtn = document.getElementById('removePhotoBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const saveStoryBtn = document.getElementById('saveStoryBtn');

const dictateBtn = document.getElementById('dictateBtn');
const dictateLabel = document.getElementById('dictateLabel');
const dictateStatus = document.getElementById('dictateStatus');

const feedSearch = document.getElementById('feedSearch');
const categoryPills = document.getElementById('categoryPills');
const storyCount = document.getElementById('storyCount');
const activeTagBar = document.getElementById('activeTagBar');
const activeTagName = document.getElementById('activeTagName');
const clearTagFilterBtn = document.getElementById('clearTagFilterBtn');
const storyFeed = document.getElementById('storyFeed');

const statStories = document.getElementById('statStories');
const statPhotos = document.getElementById('statPhotos');
const statTags = document.getElementById('statTags');
const statSpan = document.getElementById('statSpan');
const directorySearch = document.getElementById('directorySearch');
const directoryList = document.getElementById('directoryList');

const backupBtn = document.getElementById('backupBtn');
const restoreBtn = document.getElementById('restoreBtn');
const restoreInput = document.getElementById('restoreInput');
const printBtn = document.getElementById('printBtn');

const readModal = document.getElementById('readModal');
const modalBackdrop = document.getElementById('modalBackdrop');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalCloseFooterBtn = document.getElementById('modalCloseFooterBtn');
const modalCategory = document.getElementById('modalCategory');
const modalDate = document.getElementById('modalDate');
const modalTitle = document.getElementById('modalTitle');
const modalTags = document.getElementById('modalTags');
const modalPhotoWrap = document.getElementById('modalPhotoWrap');
const modalPhoto = document.getElementById('modalPhoto');
const modalBody = document.getElementById('modalBody');
const modalEditBtn = document.getElementById('modalEditBtn');
const modalPrintBtn = document.getElementById('modalPrintBtn');

function getGitHubToken() {
  const hashToken = new URLSearchParams(window.location.hash.slice(1)).get('token');
  if (hashToken) {
    localStorage.setItem('gh_journal_token', hashToken.trim());
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return hashToken.trim();
  }
  let token = localStorage.getItem('gh_journal_token');
  if (!token) {
    token = prompt('Enter your GitHub Personal Access Token to sync stories:');
    if (token) localStorage.setItem('gh_journal_token', token.trim());
  }
  return token;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseTags(str) {
  return str
    .split(',')
    .map(t => t.trim())
    .filter(Boolean);
}

function extractYear(dateStr) {
  const match = String(dateStr || '').match(/\b(18|19|20)\d{2}\b/);
  return match ? parseInt(match[0], 10) : null;
}

function flashSaved(label = 'Saved just now') {
  saveIndicator.textContent = label;
  setTimeout(() => {
    saveIndicator.textContent = githubSha ? 'Synced to GitHub' : 'Saved locally';
  }, 2500);
}

function getGitHubToken() {
  let token = localStorage.getItem('gh_journal_token');
  if (!token) {
    token = prompt('Enter your GitHub Personal Access Token to sync stories:');
    if (token) {
      localStorage.setItem('gh_journal_token', token.trim());
    }
  }
  return token;
}

async function loadStoriesFromGitHub() {
  const token = getGitHubToken();
  if (!token) return;

  const url = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${GH_PATH}`;
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json'
      }
    });

    if (!res.ok) {
      console.error('Failed to load stories from GitHub:', res.status);
      saveIndicator.textContent = 'Offline / Local';
      return;
    }

    const data = await res.json();
    githubSha = data.sha;
    const decoded = decodeURIComponent(escape(atob(data.content.replace(/\n/g, ''))));
    const parsed = JSON.parse(decoded);

    if (Array.isArray(parsed)) {
      stories = parsed;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stories));
      } catch {}
      renderFeed();
      if (!directoryView.classList.contains('hidden')) renderDirectory();
      saveIndicator.textContent = 'Synced to GitHub';
    }
  } catch (err) {
    console.error('Error loading from GitHub:', err);
    saveIndicator.textContent = 'Offline / Local';
  }
}

async function saveStoriesToGitHub() {
  const token = getGitHubToken();
  if (!token) return;

  const url = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${GH_PATH}`;
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(stories, null, 2))));

  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: `Update journal (${new Date().toISOString().slice(0, 10)})`,
        content: encoded,
        sha: githubSha
      })
    });

    if (res.ok) {
      const result = await res.json();
      githubSha = result.content.sha;
      flashSaved('Synced to GitHub');
    } else {
      const err = await res.json().catch(() => ({}));
      alert(`Could not save to GitHub (${res.status}): ${err.message || 'Check your token and repo settings.'}`);
    }
  } catch (err) {
    console.error('Error saving to GitHub:', err);
    alert('Could not reach GitHub. Story was saved locally in this browser.');
  }
}

async function uploadPhotoToGitHub(base64DataUrl) {
  const token = getGitHubToken();
  if (!token) throw new Error('Missing GitHub token');

  const base64Content = base64DataUrl.split(',')[1];
  const fileName = `images/photo-${Date.now()}.jpg`;
  const url = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${fileName}`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: `Add photo ${fileName}`,
      content: base64Content
    })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Photo upload failed (${res.status})`);
  }

  return fileName;
}

async function resolvePrivatePhoto(photoPath) {
  if (!photoPath) return '';
  if (photoPath.startsWith('data:') || photoPath.startsWith('blob:')) return photoPath;
  if (photoUrlCache.has(photoPath)) return photoUrlCache.get(photoPath);

  const token = getGitHubToken();
  if (!token) return '';

  const url = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${photoPath}`;
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.raw'
      }
    });
    if (!res.ok) return '';
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    photoUrlCache.set(photoPath, objectUrl);
    return objectUrl;
  } catch {
    return '';
  }
}

function loadStories() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      stories = JSON.parse(raw);
    } catch {
      stories = [];
    }
  } else {
    stories = [];
  }
}

function saveStories() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stories));
  } catch {
    console.warn('localStorage full; relying on GitHub sync.');
  }
  flashSaved();
  saveStoriesToGitHub();
}

function saveDraft() {
  if (editingId) return;
  const draft = {
    title: storyTitle.value,
    date: storyDate.value,
    category: storyCategory.value,
    tags: storyTags.value,
    body: storyBody.value,
    photo: currentPhoto
  };
  const hasContent = draft.title || draft.date || draft.tags || draft.body || draft.photo;
  if (hasContent) {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      draftBadge.textContent = 'Draft saved';
      draftBadge.classList.remove('hidden');
    } catch {
      delete draft.photo;
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      draftBadge.textContent = 'Draft saved (photo too large for local draft)';
      draftBadge.classList.remove('hidden');
    }
  } else {
    localStorage.removeItem(DRAFT_KEY);
    draftBadge.classList.add('hidden');
  }
}

function loadDraft() {
  const raw = localStorage.getItem(DRAFT_KEY);
  if (!raw) return;
  try {
    const draft = JSON.parse(raw);
    storyTitle.value = draft.title || '';
    storyDate.value = draft.date || '';
    storyCategory.value = draft.category || 'Family';
    storyTags.value = draft.tags || '';
    storyBody.value = draft.body || '';
    if (draft.photo) {
      currentPhoto = draft.photo;
      photoPreviewImg.src = '';
      photoPreviewWrap.classList.remove('hidden');
      resolvePrivatePhoto(currentPhoto).then(url => {
        if (url) photoPreviewImg.src = url;
      });
    }
    if (draft.title || draft.date || draft.tags || draft.body || draft.photo) {
      draftBadge.classList.remove('hidden');
    }
  } catch {
    localStorage.removeItem(DRAFT_KEY);
  }
}

function resetComposer() {
  editingId = null;
  currentPhoto = '';
  storyForm.reset();
  storyCategory.value = 'Family';
  photoPreviewWrap.classList.add('hidden');
  photoPreviewImg.src = '';
  composerHeading.textContent = 'New Story';
  saveStoryBtn.textContent = 'Save Story';
  cancelEditBtn.classList.add('hidden');
  draftBadge.classList.add('hidden');
  localStorage.removeItem(DRAFT_KEY);
}

function switchView(view) {
  if (view === 'directory') {
    feedView.classList.add('hidden');
    directoryView.classList.remove('hidden');
    tabFeed.classList.remove('active');
    tabDirectory.classList.add('active');
    renderDirectory();
  } else {
    directoryView.classList.add('hidden');
    feedView.classList.remove('hidden');
    tabDirectory.classList.remove('active');
    tabFeed.classList.add('active');
    renderFeed();
  }
}

function renderCategoryPills() {
  categoryPills.innerHTML = CATEGORIES.map(cat => `
    <button type="button" class="pill ${cat === activeCategory ? 'active' : ''}" data-cat="${cat}">
      ${cat}
    </button>
  `).join('');

  categoryPills.querySelectorAll('.pill').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      renderCategoryPills();
      renderFeed();
    });
  });
}

function renderFeed() {
  const q = feedSearch.value.trim().toLowerCase();

  if (activeTag) {
    activeTagBar.classList.remove('hidden');
    activeTagName.textContent = activeTag;
  } else {
    activeTagBar.classList.add('hidden');
  }

  const filtered = stories
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .filter(s => {
      if (activeCategory !== 'All' && s.category !== activeCategory) return false;
      if (activeTag && !(s.tags || []).some(t => t.toLowerCase() === activeTag.toLowerCase())) return false;
      if (q) {
        const hay = `${s.title} ${s.date} ${s.category} ${s.body} ${(s.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  storyCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'story' : 'stories'}`;

  if (filtered.length === 0) {
    storyFeed.innerHTML = `<div class="empty-state">No stories yet. Write your first story above!</div>`;
    return;
  }

  storyFeed.innerHTML = filtered.map(s => {
    const tagsHtml = (s.tags || []).length
      ? `<div class="tag-list">${s.tags.map(t => `<button type="button" class="tag-chip" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('')}</div>`
      : '';
    const photoHtml = s.photo
      ? `<img src="" data-photo-path="${escapeHtml(s.photo)}" alt="${escapeHtml(s.title)}" class="story-photo" data-read="${s.id}">`
      : '';

    return `
      <article class="story-card">
        <div class="story-card-top">
          <h3 class="story-card-title" data-read="${s.id}">${escapeHtml(s.title)}</h3>
          <div class="story-meta">
            <span class="badge">${escapeHtml(s.category)}</span>
            ${s.date ? `<span class="story-date">${escapeHtml(s.date)}</span>` : ''}
          </div>
        </div>
        <div class="story-body">${escapeHtml(s.body)}</div>
        ${photoHtml}
        ${tagsHtml}
        <div class="story-actions no-print">
          <button type="button" class="btn-link" data-read="${s.id}">Read</button>
          <button type="button" class="btn-link" data-edit="${s.id}">Edit</button>
          <button type="button" class="btn-link btn-danger-link" data-delete="${s.id}">Delete</button>
        </div>
      </article>
    `;
  }).join('');

  storyFeed.querySelectorAll('img[data-photo-path]').forEach(async imgEl => {
    const url = await resolvePrivatePhoto(imgEl.dataset.photoPath);
    if (url) imgEl.src = url;
  });

  storyFeed.querySelectorAll('[data-read]').forEach(el => {
    el.addEventListener('click', () => openModal(el.dataset.read));
  });
  storyFeed.querySelectorAll('[data-edit]').forEach(el => {
    el.addEventListener('click', () => startEdit(el.dataset.edit));
  });
  storyFeed.querySelectorAll('[data-delete]').forEach(el => {
    el.addEventListener('click', () => deleteStory(el.dataset.delete));
  });
  storyFeed.querySelectorAll('[data-tag]').forEach(el => {
    el.addEventListener('click', () => {
      activeTag = el.dataset.tag;
      renderFeed();
    });
  });
}

function renderDirectory() {
  const q = directorySearch.value.trim().toLowerCase();

  const photoCount = stories.filter(s => Boolean(s.photo)).length;
  const tagSet = new Set();
  const years = [];
  stories.forEach(s => {
    (s.tags || []).forEach(t => tagSet.add(t.toLowerCase()));
    const y = extractYear(s.date);
    if (y) years.push(y);
  });

  statStories.textContent = stories.length;
  statPhotos.textContent = photoCount;
  statTags.textContent = tagSet.size;
  statSpan.textContent = years.length
    ? (Math.min(...years) === Math.max(...years) ? `${Math.min(...years)}` : `${Math.min(...years)}–${Math.max(...years)}`)
    : '—';

  const filtered = stories.filter(s => {
    if (!q) return true;
    const hay = `${s.title} ${s.date} ${s.category} ${(s.tags || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    directoryList.innerHTML = `<div class="empty-state">No stories found in directory.</div>`;
    return;
  }

  const groups = new Map();

  if (directoryGroup === 'all') {
    const sorted = filtered.slice().sort((a, b) => (extractYear(a.date) || 9999) - (extractYear(b.date) || 9999));
    groups.set('All Stories', sorted);
  } else if (directoryGroup === 'year') {
    filtered.forEach(s => {
      const key = extractYear(s.date) ? String(extractYear(s.date)) : 'Undated';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    });
  } else if (directoryGroup === 'category') {
    filtered.forEach(s => {
      const key = s.category || 'Other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    });
  } else if (directoryGroup === 'tag') {
    filtered.forEach(s => {
      const list = (s.tags && s.tags.length) ? s.tags : ['Untagged'];
      list.forEach(t => {
        if (!groups.has(t)) groups.set(t, []);
        groups.get(t).push(s);
      });
    });
  }

  const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
    if (a === 'Undated' || a === 'Untagged') return 1;
    if (b === 'Undated' || b === 'Untagged') return -1;
    return a.localeCompare(b);
  });

  directoryList.innerHTML = sortedKeys.map(key => {
    const rows = groups.get(key).map(s => `
      <div class="directory-row" data-read="${s.id}">
        <span class="dir-title">${escapeHtml(s.title)}</span>
        <span class="dir-date">${escapeHtml(s.date || '—')}</span>
        <span class="badge">${escapeHtml(s.category)}</span>
        <span class="dir-photo-flag">${s.photo ? 'Photo' : ''}</span>
      </div>
    `).join('');

    return `
      <div class="directory-group">
        <h3 class="directory-group-title">${escapeHtml(key)} (${groups.get(key).length})</h3>
        <div class="directory-table">${rows}</div>
      </div>
    `;
  }).join('');

  directoryList.querySelectorAll('[data-read]').forEach(el => {
    el.addEventListener('click', () => openModal(el.dataset.read));
  });
}

function startEdit(id) {
  const s = stories.find(item => item.id === id);
  if (!s) return;
  closeModal();
  switchView('feed');
  editingId = s.id;
  storyTitle.value = s.title;
  storyDate.value = s.date || '';
  storyCategory.value = s.category || 'Family';
  storyTags.value = (s.tags || []).join(', ');
  storyBody.value = s.body;
  currentPhoto = s.photo || '';
  if (currentPhoto) {
    photoPreviewImg.src = '';
    photoPreviewWrap.classList.remove('hidden');
    resolvePrivatePhoto(currentPhoto).then(url => {
      if (url) photoPreviewImg.src = url;
    });
  } else {
    photoPreviewWrap.classList.add('hidden');
  }
  composerHeading.textContent = 'Edit Story';
  saveStoryBtn.textContent = 'Update Story';
  cancelEditBtn.classList.remove('hidden');
  draftBadge.classList.add('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteStory(id) {
  if (!confirm('Delete this story?')) return;
  stories = stories.filter(s => s.id !== id);
  saveStories();
  renderFeed();
  if (!directoryView.classList.contains('hidden')) renderDirectory();
}

function openModal(id) {
  const s = stories.find(item => item.id === id);
  if (!s) return;
  activeModalStoryId = s.id;
  modalCategory.textContent = s.category;
  modalDate.textContent = s.date || '';
  modalTitle.textContent = s.title;
  modalBody.textContent = s.body;
  modalTags.innerHTML = (s.tags || []).map(t => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('');
  if (s.photo) {
    modalPhoto.src = '';
    modalPhotoWrap.classList.remove('hidden');
    resolvePrivatePhoto(s.photo).then(url => {
      if (url) modalPhoto.src = url;
    });
  } else {
    modalPhotoWrap.classList.add('hidden');
  }
  readModal.classList.remove('hidden');
}

function closeModal() {
  readModal.classList.add('hidden');
  activeModalStoryId = null;
}

function initDictation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    dictateBtn.disabled = true;
    dictateLabel.textContent = 'Dictate (N/A)';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onresult = event => {
    let added = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        added += event.results[i][0].transcript + ' ';
      }
    }
    if (added) {
      storyBody.value = (storyBody.value + (storyBody.value && !storyBody.value.endsWith(' ') ? ' ' : '') + added).trimStart();
      saveDraft();
    }
  };

  recognition.onerror = () => {
    stopDictation();
    dictateStatus.textContent = 'Microphone error or permission denied.';
    dictateStatus.classList.remove('hidden');
  };

  recognition.onend = () => {
    if (isDictating) stopDictation();
  };
}

function stopDictation() {
  isDictating = false;
  dictateBtn.classList.remove('btn-dictating');
  dictateLabel.textContent = 'Dictate';
  dictateStatus.classList.add('hidden');
  if (recognition) {
    try { recognition.stop(); } catch {}
  }
}

tabFeed.addEventListener('click', () => switchView('feed'));
tabDirectory.addEventListener('click', () => switchView('directory'));

[storyTitle, storyDate, storyCategory, storyTags, storyBody].forEach(el => {
  el.addEventListener('input', saveDraft);
});

clearDraftBtn.addEventListener('click', resetComposer);
cancelEditBtn.addEventListener('click', resetComposer);

photoInput.addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.name.toLowerCase().endsWith('.heic') || file.type === 'image/heic') {
    alert('iPhone HEIC photos are not supported by most browsers. Please use a JPG or PNG photo.');
    photoInput.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => alert('Could not read that photo file.');
  reader.onload = ev => {
    const img = new Image();
    img.onerror = () => alert('Could not decode that image. Please try a JPG or PNG.');
    img.onload = () => {
      const maxWidth = 800;
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      currentPhoto = canvas.toDataURL('image/jpeg', 0.68);
      photoPreviewImg.src = currentPhoto;
      photoPreviewWrap.classList.remove('hidden');
      saveDraft();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

removePhotoBtn.addEventListener('click', () => {
  currentPhoto = '';
  photoInput.value = '';
  photoPreviewWrap.classList.add('hidden');
  saveDraft();
});

dictateBtn.addEventListener('click', () => {
  if (!recognition) return;
  if (isDictating) {
    stopDictation();
  } else {
    isDictating = true;
    dictateBtn.classList.add('btn-dictating');
    dictateLabel.textContent = 'Stop';
    dictateStatus.textContent = 'Listening... speak normally.';
    dictateStatus.classList.remove('hidden');
    try {
      recognition.start();
    } catch {
      stopDictation();
    }
  }
});

storyForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (isDictating) stopDictation();

  saveStoryBtn.disabled = true;
  saveStoryBtn.textContent = 'Saving...';

  try {
    let photoPath = currentPhoto;

    if (photoPath && photoPath.startsWith('data:')) {
      photoPath = await uploadPhotoToGitHub(photoPath);
    }

    const data = {
      title: storyTitle.value.trim(),
      date: storyDate.value.trim(),
      category: storyCategory.value,
      tags: parseTags(storyTags.value),
      body: storyBody.value.trim(),
      photo: photoPath
    };

    if (editingId) {
      const idx = stories.findIndex(s => s.id === editingId);
      if (idx !== -1) {
        stories[idx] = { ...stories[idx], ...data };
      }
    } else {
      stories.push({
        id: 'story-' + Date.now(),
        ...data,
        createdAt: Date.now()
      });
    }

    saveStories();
    resetComposer();
    renderFeed();
  } catch (err) {
    alert(`Could not save story: ${err.message}`);
  } finally {
    saveStoryBtn.disabled = false;
    saveStoryBtn.textContent = editingId ? 'Update Story' : 'Save Story';
  }
});

feedSearch.addEventListener('input', renderFeed);
clearTagFilterBtn.addEventListener('click', () => {
  activeTag = '';
  renderFeed();
});

document.querySelectorAll('.group-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.group-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    directoryGroup = btn.dataset.group;
    renderDirectory();
  });
});

directorySearch.addEventListener('input', renderDirectory);

backupBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(stories, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

restoreBtn.addEventListener('click', () => restoreInput.click());
restoreInput.addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (Array.isArray(parsed)) {
        stories = parsed;
        saveStories();
        renderFeed();
        if (!directoryView.classList.contains('hidden')) renderDirectory();
        alert('Backup restored.');
      }
    } catch {
      alert('Invalid backup file.');
    }
  };
  reader.readAsText(file);
});

printBtn.addEventListener('click', () => window.print());

closeModalBtn.addEventListener('click', closeModal);
modalCloseFooterBtn.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', closeModal);
modalEditBtn.addEventListener('click', () => {
  if (activeModalStoryId) startEdit(activeModalStoryId);
});
modalPrintBtn.addEventListener('click', () => window.print());
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !readModal.classList.contains('hidden')) closeModal();
});

loadStories();
loadDraft();
initDictation();
renderCategoryPills();
renderFeed();
loadStoriesFromGitHub();

const KEY = 'xiangshenme.v1';

function load() {
  const base = { notes: {}, projects: {}, works: [] };
  try {
    return Object.assign(base, JSON.parse(localStorage.getItem(KEY)) || {});
  } catch {
    return base;
  }
}

const data = load();

export const uid = () => Math.random().toString(36).slice(2, 9);

export const store = {
  data,
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch {
      return false; // 容量滿時維持記憶體內的資料
    }
  },
  notes(assetId) {
    if (!data.notes[assetId]) data.notes[assetId] = [];
    return data.notes[assetId];
  },
  project(assetId) {
    if (!data.projects[assetId]) {
      data.projects[assetId] = { pose: null, pick: null, scene: null, title: '', text: '', wordsA: [], wordsB: [], workId: null };
    }
    return data.projects[assetId];
  },
  pickedLink(assetId) {
    const p = store.project(assetId);
    for (const n of store.notes(assetId)) {
      const l = n.links.find((x) => x.id === p.pick);
      if (l) return l;
    }
    return null;
  },
};

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

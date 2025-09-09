import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js';

const STORAGE_KEY = 'cree_horarios_v1';
const CATEGORIES = ['Electro', 'Mecano', 'Hidro'];

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed ? parsed : {};
  } catch (e) {
    console.error('No se pudo leer localStorage', e);
    return {};
  }
}

function saveStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    console.error('No se pudo guardar en localStorage', e);
  }
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`; // Formato input[type=date]
}

function toDateTime(fecha, hora) {
  // Construye una fecha ISO con hora local
  try {
    const [y, m, d] = fecha.split('-').map(Number);
    const [hh, mm] = hora.split(':').map(Number);
    return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
  } catch {
    return new Date(NaN);
  }
}

function formatDate(fecha) {
  // fecha en formato YYYY-MM-DD -> DD/MM/YYYY
  const [y, m, d] = fecha.split('-');
  if (!y || !m || !d) return fecha || '';
  return `${d}/${m}/${y}`;
}

function formatTime(hora) {
  // 24h a HH:MM
  if (!hora) return '';
  const [hh = '00', mm = '00'] = hora.split(':');
  return `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`;
}

function renderCategory(category, store) {
  const tbody = document.querySelector(`table.tabla[data-category="${category}"] tbody`);
  if (!tbody) return;
  tbody.innerHTML = '';

  const entries = Array.isArray(store[category]) ? store[category].slice() : [];

  // Ordenar por fecha+hora ascendente
  entries.sort((a, b) => toDateTime(a.fecha, a.hora) - toDateTime(b.fecha, a.hora));

  const today = getTodayStr();

  if (entries.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.textContent = 'Sin registros';
    td.style.color = '#6b7280';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  for (const item of entries) {
    const tr = document.createElement('tr');
    if (item.fecha === today) tr.classList.add('hoy');

    const tdFecha = document.createElement('td');
    tdFecha.textContent = formatDate(item.fecha);

    const tdHora = document.createElement('td');
    tdHora.textContent = formatTime(item.hora);

    const tdDur = document.createElement('td');
    tdDur.textContent = `${item.duracion} min`;

    const tdNotas = document.createElement('td');
    tdNotas.textContent = item.notas || '';

    const tdAcc = document.createElement('td');
    tdAcc.className = 'acciones';
    const btnDel = document.createElement('button');
    btnDel.className = 'btn btn-danger';
    btnDel.type = 'button';
    btnDel.textContent = 'Borrar';
    btnDel.addEventListener('click', () => {
      deleteEntry(category, item.id);
    });
    tdAcc.appendChild(btnDel);

    tr.appendChild(tdFecha);
    tr.appendChild(tdHora);
    tr.appendChild(tdDur);
    tr.appendChild(tdNotas);
    tr.appendChild(tdAcc);

    tbody.appendChild(tr);
  }
}

function addEntry(category, data) {
  const store = loadStore();
  const list = Array.isArray(store[category]) ? store[category] : [];
  list.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(16).slice(2)}`,
    fecha: data.fecha,
    hora: data.hora,
    duracion: Number(data.duracion) || 0,
    notas: data.notas || ''
  });
  store[category] = list;
  saveStore(store);
  renderCategory(category, store);
}

function deleteEntry(category, id) {
  const store = loadStore();
  const list = Array.isArray(store[category]) ? store[category] : [];
  store[category] = list.filter(x => x.id !== id);
  saveStore(store);
  renderCategory(category, store);
}

function clearCategory(category) {
  const ok = confirm(`¿Limpiar todos los registros de ${category}?`);
  if (!ok) return;
  const store = loadStore();
  store[category] = [];
  saveStore(store);
  renderCategory(category, store);
}

function handleFormSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const category = form.dataset.category;

  const fecha = form.fecha.value;
  const hora = form.hora.value;
  const duracion = form.duracion.value;
  const notas = form.notas.value;

  if (!fecha || !hora || !duracion) {
    alert('Por favor completa fecha, hora y duración.');
    return;
  }

  const dt = toDateTime(fecha, hora);
  if (isNaN(dt.getTime())) {
    alert('Fecha u hora inválida.');
    return;
  }

  addEntry(category, { fecha, hora, duracion, notas });
  form.reset();
}

function download(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportJSON() {
  const store = loadStore();
  const pretty = JSON.stringify(store, null, 2);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  download(`cree-horarios-${ts}.json`, pretty);
}

function importJSONFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (typeof data !== 'object' || data === null) throw new Error('Formato inválido');
      const ok = confirm('Esto reemplazará tus horarios actuales. ¿Deseas continuar?');
      if (!ok) return;
      saveStore(data);
      // Re-render
      const store = loadStore();
      for (const cat of CATEGORIES) {
        if (!Array.isArray(store[cat])) store[cat] = [];
        renderCategory(cat, store);
      }
      alert('Importación completada.');
    } catch (e) {
      alert('No se pudo importar el archivo JSON. Verifica el formato.');
      console.error(e);
    }
  };
  reader.readAsText(file);
}

function seedInitialData(store) {
  // Días solicitados del mes actual
  const targetDays = [9, 10, 12, 16, 17, 19];
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');

  // Mapa de horarios por categoría
  const schedule = [
    { category: 'Electro', hora: '08:00' },
    { category: 'Mecano',  hora: '09:00' },
    { category: 'Hidro',   hora: '10:00' },
  ];

  let changed = false;

  for (const d of targetDays) {
    const dd = String(d).padStart(2, '0');
    const fecha = `${y}-${m}-${dd}`;
    for (const { category, hora } of schedule) {
      const list = Array.isArray(store[category]) ? store[category] : (store[category] = []);
      const exists = list.some(x => x.fecha === fecha && x.hora === hora);
      if (!exists) {
        list.push({
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(16).slice(2)}`,
          fecha,
          hora,
          duracion: 45,
          notas: 'Programado'
        });
        changed = true;
      }
    }
  }

  if (changed) saveStore(store);
  return store;
}

const firebaseConfig = (typeof window !== 'undefined' && window.FIREBASE_CONFIG) ? window.FIREBASE_CONFIG : null;

const FB = { app: null, auth: null, user: null };

async function initFirebase() {
  try {
    if (!firebaseConfig) {
      console.warn('FIREBASE_CONFIG no está definido. Saltando inicialización de Firebase.');
      return;
    }
    FB.app = initializeApp(firebaseConfig);
    FB.auth = getAuth(FB.app);

    // Registrar listener de estado SIEMPRE
    onAuthStateChanged(FB.auth, (user) => {
      FB.user = user || null;
      if (FB.user) {
        console.log('Firebase Auth listo. uid:', FB.user.uid);
      } else {
        console.log('No hay usuario autenticado en Firebase (aún).');
      }
      updateAuthUI();
    });
  } catch (e) {
    console.error('Error inicializando Firebase/Auth:', e);
  }
}

function init() {
  // Form submissions
  document.querySelectorAll('form.form-horario').forEach(form => {
    form.addEventListener('submit', handleFormSubmit);
  });

  // Clear buttons
  document.querySelectorAll('button.btn-clear[data-category]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.category;
      clearCategory(cat);
    });
  });

  // Auth UI events
  setupAuthUI();

  // Render all
  let store = loadStore();
  // Seed datos del usuario (evita duplicados si ya existen)
  store = seedInitialData(store);
  for (const cat of CATEGORIES) {
    if (!Array.isArray(store[cat])) store[cat] = [];
    renderCategory(cat, store);
  }

  // Smooth scroll for anchors in terapias
  document.querySelectorAll('.terapias a[href^="#"]').forEach(a => {
    a.addEventListener('click', (ev) => {
      const href = a.getAttribute('href');
      const el = document.querySelector(href);
      if (el) {
        ev.preventDefault();
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // Accordion: Mecano ejercicios
  const mainToggle = document.getElementById('ejercicios-toggle');
  const mainPanel = document.getElementById('ejercicios-panel');
  if (mainToggle && mainPanel) {
    mainToggle.addEventListener('click', () => {
      const expanded = mainToggle.getAttribute('aria-expanded') === 'true';
      mainToggle.setAttribute('aria-expanded', String(!expanded));
      if (expanded) {
        mainPanel.setAttribute('hidden', '');
      } else {
        mainPanel.removeAttribute('hidden');
      }
    });
  }

  document.querySelectorAll('.accordion-item').forEach(item => {
    const btn = item.querySelector('.accordion-item-toggle');
    const panel = item.querySelector('.accordion-item-panel');
    if (!btn || !panel) return;
    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      if (expanded) {
        panel.setAttribute('hidden', '');
      } else {
        panel.removeAttribute('hidden');
      }
    });
  });

  // Export / Import
  const btnExport = document.getElementById('btn-exportar');
  const inputImport = document.getElementById('input-importar');
  if (btnExport) btnExport.addEventListener('click', exportJSON);
  if (inputImport) inputImport.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    importJSONFile(file);
    e.target.value = '';
  });
}

function setupAuthUI() {
  const emailEl = document.getElementById('auth-email');
  const passEl = document.getElementById('auth-password');
  const btnLogin = document.getElementById('btn-login');
  const btnLogout = document.getElementById('btn-logout');
  if (btnLogin) {
    btnLogin.addEventListener('click', async () => {
      try {
        const email = emailEl && emailEl.value ? emailEl.value.trim() : '';
        const password = passEl && passEl.value ? passEl.value : '';
        if (!email || !password) {
          alert('Ingresa email y contraseña.');
          return;
        }
        await signInWithEmailAndPassword(FB.auth, email, password);
      } catch (err) {
        console.error('Error al iniciar sesión:', err);
        const msg = (err && err.code) ? String(err.code) : 'Error desconocido';
        alert('No se pudo iniciar sesión: ' + msg);
      }
    });
  }
  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      try {
        await signOut(FB.auth);
      } catch (err) {
        console.error('Error al cerrar sesión:', err);
        alert('No se pudo cerrar sesión.');
      }
    });
  }
  // Pintar estado inicial
  updateAuthUI();
}

function updateAuthUI() {
  const boxOut = document.getElementById('auth-signed-out');
  const boxIn = document.getElementById('auth-signed-in');
  const userSpan = document.getElementById('auth-user');
  const emailEl = document.getElementById('auth-email');
  const passEl = document.getElementById('auth-password');
  if (FB.user) {
    if (boxOut) boxOut.setAttribute('hidden', '');
    if (boxIn) boxIn.removeAttribute('hidden');
    if (userSpan) userSpan.textContent = FB.user.email || FB.user.uid;
    if (emailEl) emailEl.value = '';
    if (passEl) passEl.value = '';
  } else {
    if (boxIn) boxIn.setAttribute('hidden', '');
    if (boxOut) boxOut.removeAttribute('hidden');
    if (userSpan) userSpan.textContent = '';
  }
}

document.addEventListener('DOMContentLoaded', () => { init(); initFirebase(); });
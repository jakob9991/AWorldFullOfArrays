import { SaveManager } from '../game/core/state/SaveManager.js';

const mainMenu = document.getElementById('main-menu-container');
const saveLoadScreen = document.getElementById('save-load-screen');

const btnNew = document.getElementById('btn-start-new');
const btnContinue = document.getElementById('btn-continue');
const btnLoadMenu = document.getElementById('btn-load-menu');
const backBtn = document.getElementById('back-to-menu');
const startBtn = document.querySelector('.btn-start');
const saveSlotsList = document.querySelector('.save-slots-list');
const continueMeta = document.getElementById('continue-meta');

const customBtn = document.getElementById('menu-custom');
const settingsBtn = document.getElementById('menu-settings');

function showSaveLoadScreen() {
  if (mainMenu) mainMenu.classList.add('hidden');
  if (saveLoadScreen) saveLoadScreen.classList.remove('hidden');
  renderSaveSlots();
}

function showMainMenu() {
  if (saveLoadScreen) saveLoadScreen.classList.add('hidden');
  if (mainMenu) mainMenu.classList.remove('hidden');
}

function startGame() {
  window.location.href = 'game.html';
}

function updatePrimaryButtons() {
  const slots = SaveManager.getSlots();
  const hasSave = slots.length > 0;
  const active = SaveManager.getActiveSlotId();
  if (!active && hasSave) {
    SaveManager.setActiveSlotId(slots[0].id);
  }

  if (btnNew) btnNew.classList.toggle('hidden', hasSave);
  if (btnContinue) btnContinue.classList.toggle('hidden', !hasSave);
  if (btnLoadMenu) btnLoadMenu.classList.toggle('hidden', !hasSave);

  if (continueMeta) {
    const activeId = SaveManager.getActiveSlotId();
    if (!activeId) {
      continueMeta.textContent = 'Level 1';
      return;
    }
    const levelRaw = localStorage.getItem(SaveManager.scopedKeyForSlot(activeId, 'levelIndex'));
    const levelIndex = parseInt(levelRaw || '1', 10);
    const levelLabel = Number.isFinite(levelIndex) ? levelIndex : 1;
    continueMeta.textContent = `Level ${levelLabel}`;
  }
}

function createNewSlotOrWarn() {
  const slot = SaveManager.createSlot();
  if (!slot) {
    alert('Es sind bereits 3 Spielstaende vorhanden. Bitte loesche einen Slot, um ein neues Abenteuer zu starten.');
    showSaveLoadScreen();
    return null;
  }
  return slot;
}

function renderSaveSlots() {
  if (!saveSlotsList) return;
  const slots = SaveManager.getSlots();
  saveSlotsList.innerHTML = '';

  for (let i = 0; i < 3; i += 1) {
    const slot = slots[i];
    if (slot) {
      const levelRaw = localStorage.getItem(SaveManager.scopedKeyForSlot(slot.id, 'levelIndex'));
      const levelIndex = parseInt(levelRaw || '1', 10);
      const levelLabel = Number.isFinite(levelIndex) ? levelIndex : 1;
      const updatedAt = Number(slot.updatedAt);
      const updatedLabel = Number.isFinite(updatedAt) ? formatDate(updatedAt) : 'n/a';
      const slotEl = document.createElement('div');
      slotEl.className = 'save-slot used';
      slotEl.innerHTML = `
        <div class="slot-info">
          <span class="slot-name">${slot.name}</span>
          <span class="slot-meta">Level ${levelLabel} - ${updatedLabel}</span>
        </div>
        <div class="slot-actions">
          <button class="load-btn">LADEN</button>
          <button class="delete-btn">LOESCHEN</button>
        </div>
      `;
      const loadBtn = slotEl.querySelector('.load-btn');
      const deleteBtn = slotEl.querySelector('.delete-btn');
      loadBtn.addEventListener('click', () => {
        SaveManager.setActiveSlotId(slot.id);
        startGame();
      });
      deleteBtn.addEventListener('click', () => {
        const ok = confirm(`Slot "${slot.name}" wirklich loeschen?`);
        if (!ok) return;
        SaveManager.deleteSlot(slot.id);
        updatePrimaryButtons();
        renderSaveSlots();
      });
      saveSlotsList.appendChild(slotEl);
    } else {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'save-slot empty';
      emptyEl.innerHTML = '<span class="slot-empty-text">-- LEER --</span>';
      saveSlotsList.appendChild(emptyEl);
    }
  }
}

function formatDate(timestamp) {
  if (!Number.isFinite(timestamp)) return 'n/a';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'n/a';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

function openCustom() {
  console.log('[MainMenu] Custom game clicked');
}

function openSettings() {
  console.log('[MainMenu] Settings clicked');
}

updatePrimaryButtons();
renderSaveSlots();

if (btnNew) btnNew.addEventListener('click', () => {
  const slot = createNewSlotOrWarn();
  if (slot) startGame();
});
if (btnContinue) btnContinue.addEventListener('click', startGame);
if (btnLoadMenu) btnLoadMenu.addEventListener('click', showSaveLoadScreen);
if (backBtn) backBtn.addEventListener('click', showMainMenu);
if (startBtn) {
  startBtn.addEventListener('click', () => {
    const slot = createNewSlotOrWarn();
    if (slot) startGame();
  });
}

if (customBtn) {
  customBtn.addEventListener('click', openCustom);
}

if (settingsBtn) {
  settingsBtn.addEventListener('click', openSettings);
}



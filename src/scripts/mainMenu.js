import { SaveManager } from '../game/core/state/SaveManager.js';
import { SettingsManager } from '../game/core/state/SettingsManager.js';
import { AudioManager } from '../game/core/systems/AudioManager.js';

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
const customScreen = document.getElementById('custom-level-screen');
const customBackBtn = document.getElementById('custom-back');
const customLevelList = document.querySelector('.custom-level-list');
const settingsOverlay = document.getElementById('main-settings-overlay');
const closeSettingsBtn = document.getElementById('close-main-settings');
const settingsSaveBtn = document.getElementById('settings-save-btn');
const masterSlider = document.getElementById('set-vol-master');
const musicSlider = document.getElementById('set-vol-music');
const sfxSlider = document.getElementById('set-vol-sfx');
const textSlowBtn = document.getElementById('set-text-slow');
const textNormBtn = document.getElementById('set-text-norm');
const textFastBtn = document.getElementById('set-text-fast');
const autoAdvanceToggle = document.getElementById('set-auto-advance');
const languageBtn = document.getElementById('set-language');
const previewPanel = document.getElementById('settings-text-preview');
const previewMessage = document.getElementById('settings-preview-message');
const previewCloseBtn = document.getElementById('settings-preview-close');

// Confirm Delete Modal Elements
const confirmDeleteOverlay = document.getElementById('confirm-delete-overlay');
const deleteSlotNameEl = document.getElementById('delete-slot-name');
const confirmDeleteCancelBtn = document.getElementById('confirm-delete-cancel');
const confirmDeleteYesBtn = document.getElementById('confirm-delete-yes');

const settingsManager = new SettingsManager();
const audioManager = new AudioManager();
let previewInterval = null;
let previewDismissHandler = null;
let pendingDeleteSlot = null; // Slot der gelöscht werden soll

const CUSTOM_LEVELS = [1, 2, 3, 4, 5];
const UNLOCKED_LEVELS = 2; // Nur Level 1 und 2 sind freigeschaltet

// Audio initialisieren
function initAudio() {
  audioManager.initDefaultSounds();

  // Lautstärke aus Settings anwenden
  const settings = settingsManager.getState();
  const master = (settings.masterVolume || 80) / 100;
  const music = (settings.musicVolume || 60) / 100;
  const sfx = (settings.sfxVolume || 100) / 100;
  audioManager.setMasterVolume(master);
  audioManager.setMusicVolume(music);
  audioManager.setSfxVolume(sfx);
}

// Musik starten falls noch nicht läuft (bei jedem Klick aufrufen)
function ensureMusicPlaying() {
  if (!audioManager.isMusicPlaying) {
    audioManager.playBackgroundMusic();
  }
}

// Audio beim Laden initialisieren
initAudio();

// Bei jedem Klick im Dokument prüfen ob Musik läuft
document.addEventListener('click', ensureMusicPlaying, { once: false });

function showSaveLoadScreen() {
  if (mainMenu) mainMenu.classList.add('hidden');
  if (customScreen) customScreen.classList.add('hidden');
  if (saveLoadScreen) saveLoadScreen.classList.remove('hidden');
  renderSaveSlots();
}

function showMainMenu() {
  if (saveLoadScreen) saveLoadScreen.classList.add('hidden');
  if (customScreen) customScreen.classList.add('hidden');
  if (mainMenu) mainMenu.classList.remove('hidden');
}

function showCustomScreen() {
  if (mainMenu) mainMenu.classList.add('hidden');
  if (saveLoadScreen) saveLoadScreen.classList.add('hidden');
  if (customScreen) customScreen.classList.remove('hidden');
  renderCustomLevels();
}

function openMainSettings() {
  if (mainMenu) mainMenu.classList.add('hidden');
  if (saveLoadScreen) saveLoadScreen.classList.add('hidden');
  if (customScreen) customScreen.classList.add('hidden');
  if (settingsOverlay) settingsOverlay.classList.remove('hidden');
  applySettingsToUI();
}

function closeMainSettings() {
  if (settingsOverlay) settingsOverlay.classList.add('hidden');
  if (mainMenu) mainMenu.classList.remove('hidden');
  hideTextPreview();
}

function startGame() {
  window.location.href = 'game.html';
}

function clearCustomSession(slotId) {
  const prefix = SaveManager.getStoragePrefixForSlot(slotId);
  if (!prefix) return;
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach(key => localStorage.removeItem(key));
}

function startCustomLevel(level) {
  const slotId = 'custom_session';
  clearCustomSession(slotId);
  SaveManager.setActiveSlotId(slotId);
  localStorage.setItem(SaveManager.scopedKeyForSlot(slotId, 'levelIndex'), String(level));
  startGame();
}

function getSortedSlots() {
  return SaveManager.getSlots()
    .slice()
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function updatePrimaryButtons() {
  const slots = getSortedSlots();
  const hasSave = slots.length > 0;
  let activeId = SaveManager.getActiveSlotId();
  let activeSlot = slots.find(slot => slot.id === activeId) || null;
  if ((!activeId || !activeSlot) && hasSave) {
    SaveManager.setActiveSlotId(slots[0].id);
    activeId = slots[0].id;
    activeSlot = slots[0];
  }

  if (btnNew) btnNew.classList.toggle('hidden', hasSave);
  if (btnContinue) btnContinue.classList.toggle('hidden', !hasSave);
  if (btnLoadMenu) btnLoadMenu.classList.toggle('hidden', !hasSave);

  if (continueMeta) {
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
  const slots = getSortedSlots();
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
        showConfirmDelete(slot);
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

function renderCustomLevels() {
  if (!customLevelList) return;
  customLevelList.innerHTML = '';
  CUSTOM_LEVELS.forEach(level => {
    const isLocked = level > UNLOCKED_LEVELS;
    const item = document.createElement('div');
    item.className = isLocked ? 'save-slot locked' : 'save-slot used';

    if (isLocked) {
      item.innerHTML = `
        <div class="slot-info">
          <span class="slot-name locked-name">LEVEL ${level}</span>
          <span class="slot-meta locked-meta">COMING SOON</span>
        </div>
        <span class="locked-icon">🔒</span>
      `;
    } else {
      item.innerHTML = `
        <div class="slot-info">
          <span class="slot-name">LEVEL ${level}</span>
          <span class="slot-meta">STARTET BEI LEVEL ${level}</span>
        </div>
        <button class="load-btn">STARTEN</button>
      `;
      const startLevelBtn = item.querySelector('.load-btn');
      startLevelBtn.addEventListener('click', () => startCustomLevel(level));
    }

    customLevelList.appendChild(item);
  });
}

function setActiveTextSpeed(value) {
  [textSlowBtn, textNormBtn, textFastBtn].forEach(btn => {
    if (!btn) return;
    const isActive = btn.id === `set-text-${value}`;
    btn.classList.toggle('active', isActive);
  });
}

function applySettingsToUI() {
  const state = settingsManager.getState();
  if (masterSlider) masterSlider.value = String(state.masterVolume);
  if (musicSlider) musicSlider.value = String(state.musicVolume);
  if (sfxSlider) sfxSlider.value = String(state.sfxVolume);
  setActiveTextSpeed(state.textSpeed);
  if (autoAdvanceToggle) autoAdvanceToggle.checked = Boolean(state.autoAdvanceDialogue);
}

function startTextPreview(speedMs) {
  if (!previewPanel || !previewMessage) return;
  const text = 'Dies ist ein Demo-Text. So schnell wird der Text geschrieben.';
  previewPanel.classList.remove('hidden');
  previewMessage.textContent = '';

  if (previewInterval) {
    clearInterval(previewInterval);
    previewInterval = null;
  }

  let index = 0;
  previewInterval = setInterval(() => {
    previewMessage.textContent += text.charAt(index);
    index += 1;
    if (index >= text.length) {
      clearInterval(previewInterval);
      previewInterval = null;
    }
  }, speedMs);

  if (!previewDismissHandler) {
    previewDismissHandler = (e) => {
      if (e.target.closest('#settings-text-preview')) return;
      if (e.target.closest('.pixel-toggle')) return;
      hideTextPreview();
    };
    document.addEventListener('pointerdown', previewDismissHandler);
  }
}

function hideTextPreview() {
  if (previewPanel) previewPanel.classList.add('hidden');
  if (previewInterval) {
    clearInterval(previewInterval);
    previewInterval = null;
  }
  if (previewDismissHandler) {
    document.removeEventListener('pointerdown', previewDismissHandler);
    previewDismissHandler = null;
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
  showCustomScreen();
}

function openSettings() {
  console.log('[MainMenu] Settings clicked');
}

// Confirm Delete Modal Funktionen
function showConfirmDelete(slot) {
  pendingDeleteSlot = slot;
  if (deleteSlotNameEl) {
    deleteSlotNameEl.textContent = `"${slot.name}"`;
  }
  if (confirmDeleteOverlay) {
    confirmDeleteOverlay.classList.remove('hidden');
  }
}

function hideConfirmDelete() {
  pendingDeleteSlot = null;
  if (confirmDeleteOverlay) {
    confirmDeleteOverlay.classList.add('hidden');
  }
}

function confirmDelete() {
  if (!pendingDeleteSlot) return;
  SaveManager.deleteSlot(pendingDeleteSlot.id);
  hideConfirmDelete();
  updatePrimaryButtons();
  renderSaveSlots();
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
  settingsBtn.addEventListener('click', openMainSettings);
}

if (customBackBtn) {
  customBackBtn.addEventListener('click', showMainMenu);
}

if (closeSettingsBtn) {
  closeSettingsBtn.addEventListener('click', closeMainSettings);
}

if (settingsSaveBtn) {
  settingsSaveBtn.addEventListener('click', closeMainSettings);
}

if (settingsOverlay) {
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) {
      closeMainSettings();
    }
  });
}

if (masterSlider) {
  masterSlider.addEventListener('input', (e) => {
    settingsManager.setVolume('masterVolume', e.target.value);
    audioManager.setMasterVolume(e.target.value / 100);
  });
}

if (musicSlider) {
  musicSlider.addEventListener('input', (e) => {
    settingsManager.setVolume('musicVolume', e.target.value);
    audioManager.setMusicVolume(e.target.value / 100);
  });
}

if (sfxSlider) {
  sfxSlider.addEventListener('input', (e) => {
    settingsManager.setVolume('sfxVolume', e.target.value);
    audioManager.setSfxVolume(e.target.value / 100);
  });
}

if (textSlowBtn) {
  textSlowBtn.addEventListener('click', () => {
    settingsManager.setTextSpeed('slow');
    setActiveTextSpeed('slow');
    startTextPreview(settingsManager.getTypingSpeedMs());
  });
}

if (textNormBtn) {
  textNormBtn.addEventListener('click', () => {
    settingsManager.setTextSpeed('normal');
    setActiveTextSpeed('normal');
    startTextPreview(settingsManager.getTypingSpeedMs());
  });
}

if (textFastBtn) {
  textFastBtn.addEventListener('click', () => {
    settingsManager.setTextSpeed('fast');
    setActiveTextSpeed('fast');
    startTextPreview(settingsManager.getTypingSpeedMs());
  });
}

if (autoAdvanceToggle) {
  autoAdvanceToggle.addEventListener('change', (e) => {
    settingsManager.setAutoAdvanceDialogue(e.target.checked);
  });
}

if (previewCloseBtn) {
  previewCloseBtn.addEventListener('click', hideTextPreview);
}

if (languageBtn) {
  languageBtn.addEventListener('click', () => {
    alert('Verfuegbare Sprachen: Deutsch');
  });
}

// Confirm Delete Modal Event Listeners
if (confirmDeleteCancelBtn) {
  confirmDeleteCancelBtn.addEventListener('click', hideConfirmDelete);
}

if (confirmDeleteYesBtn) {
  confirmDeleteYesBtn.addEventListener('click', confirmDelete);
}

if (confirmDeleteOverlay) {
  confirmDeleteOverlay.addEventListener('click', (e) => {
    if (e.target === confirmDeleteOverlay) {
      hideConfirmDelete();
    }
  });
}



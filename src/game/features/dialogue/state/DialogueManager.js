export default class DialogueManager {
  constructor() {
    this.dialogues = null;
    this.currentDialogue = null;
    this.currentMessageIndex = 0;
    this.isShowing = false;
    this.onCompleteCallback = null;

    // Typewriter Variablen
    this.typingSpeed = 30; // ms pro Buchstabe
    this.typingInterval = null;
    this.isTyping = false;
    this.currentFullText = "";

    // UI Elemente Referenzen
    this.elements = {
      box: null,
      avatar: null,
      speaker: null,
      message: null,
      nextBtn: null,
      skipBtn: null
    };

    // MEMORY LEAK FIX: Store handler reference for cleanup
    this.keydownHandler = (e) => {
      if (!this.isShowing) return;
      if (['Enter', ' ', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        this.handleInteract();
      }
      if (e.key === 'Escape') this.skip();
    };

    this.initUI();
  }

  // 1. Lade JSON Daten
  async loadDialogues(levelIndex = 1) {
    try {
      const response = await fetch(`quests/level_${levelIndex}/aria_level_${levelIndex}_dialogues.json`);
      const data = await response.json();

      this.dialogues = data.dialogues;
      return true;
    } catch (error) {
      console.error('❌ [DialogueSystem] Fehler beim Laden:', error);
      return false;
    }
  }

  // 2. Erstelle das moderne UI (DOM-Erstellung)
  initUI() {
    // Falls schon existiert, abbrechen
    let box = document.getElementById('dialogue-box');

   
    // 3. WICHTIG: Referenzen IMMER speichern (egal ob neu erstellt oder gefunden)
    this.elements.box = box;
    this.elements.avatar = box.querySelector('#dlg-avatar');
    this.elements.speaker = box.querySelector('#dlg-speaker');
    this.elements.message = box.querySelector('#dlg-message');
    this.elements.nextBtn = box.querySelector('#dlg-btn-next');
    this.elements.closeBtn = box.querySelector('#dlg-btn-close');

    // 4. Event Listeners hinzufügen (nur wenn Elemente gefunden wurden)
    if (this.elements.nextBtn) {
        this.elements.nextBtn.addEventListener('click', () => this.handleInteract());
    }
    if (this.elements.closeBtn) {
        this.elements.closeBtn.addEventListener('click', () => this.skip());
    }
    
    // Globaler Key Listener (verhindern, dass er mehrfach registriert wird)
    // MEMORY LEAK FIX: Use stored handler reference
    if (!this.hasKeyListener) {
        document.addEventListener('keydown', this.keydownHandler);
        this.hasKeyListener = true;
    }
  }

  // 3. Dialog starten
  show(dialogueId, onComplete = null) {
    if (!this.dialogues || !this.dialogues[dialogueId]) {
      console.warn(`[DialogueSystem] ID "${dialogueId}" nicht gefunden. dialogues is:`, this.dialogues);
      if(onComplete) onComplete();
      return;
    }

    this.currentDialogue = this.dialogues[dialogueId];
    this.currentMessageIndex = 0;
    this.onCompleteCallback = onComplete;
    this.isShowing = true;

    // Hide inventory when dialogue appears
    const inventoryPanel = document.getElementById('inventory-panel');
    const inventoryToggleBtn = document.getElementById('inventory-toggle-btn-nav');
    if (inventoryPanel && !inventoryPanel.classList.contains('hidden')) {
      this.wasInventoryOpen = true;
      inventoryPanel.classList.add('hidden');
      if (inventoryToggleBtn) inventoryToggleBtn.classList.remove('active');
    } else {
      this.wasInventoryOpen = false;
    }

    // Erste Nachricht rendern (BEVOR die Box sichtbar wird)
    this.renderCurrentMessage();

    // Box einblenden (NACHDEM der Content gesetzt ist)
    this.elements.box.classList.remove('hidden');
  }

  // 4. Nachricht rendern (mit Typewriter Setup)
  renderCurrentMessage() {
    if (!this.currentDialogue) return;
   
    const msgData = this.currentDialogue.messages[this.currentMessageIndex];
    const speakerName = this.currentDialogue.speaker || "Unbekannt";

    // UI Updates
    this.elements.speaker.textContent = speakerName;
    this.elements.speaker.setAttribute('data-speaker', speakerName.toLowerCase()); // Für CSS Farben
    
    // Avatar Logik (Kannst du später mit echten Bildern ersetzen)
    this.elements.avatar.textContent = speakerName.charAt(0).toUpperCase();
    this.elements.box.setAttribute('data-emotion', msgData.emotion || 'neutral');

    // Text vorbereiten
    this.elements.message.textContent = ""; // Leeren
    this.currentFullText = msgData.text;
    
    // Button Text Logik
    const isLast = this.currentMessageIndex === this.currentDialogue.messages.length - 1;
    this.elements.nextBtn.innerHTML = isLast ? 'Beenden <span class="btn-icon">✓</span>' : 'Weiter <span class="btn-icon">▼</span>';

    // Typewriter starten
    this.startTypewriter(this.currentFullText);
  }

  // 5. Typewriter Effekt
  startTypewriter(text) {
    // Validate text parameter
    if (typeof text !== 'string' || text.length === 0) {
      console.error('[DialogueManager] Invalid text for typewriter:', text);
      this.finishTyping();
      return;
    }

    this.isTyping = true;
    let index = 0;

    // Bestehendes Interval löschen falls vorhanden
    if (this.typingInterval) {
      clearInterval(this.typingInterval);
      this.typingInterval = null;
    }

    this.typingInterval = setInterval(() => {
      this.elements.message.textContent += text.charAt(index);
      index++;

      // Scrollen falls Text zu lang wird
      this.elements.message.scrollTop = this.elements.message.scrollHeight;

      if (index >= text.length) {
        this.finishTyping();
      }
    }, this.typingSpeed);
  }

  // Tippen sofort beenden (Insta-Text)
  finishTyping() {
    this.isTyping = false;
    if (this.typingInterval) {
      clearInterval(this.typingInterval);
      this.typingInterval = null;
    }
    this.elements.message.textContent = this.currentFullText;
  }

  // 6. Interaktion (Weiter Button / Klick)
  handleInteract() {
    if (!this.isShowing || !this.currentDialogue) return; // Nur wenn Dialog aktiv ist

    if (this.isTyping) {
      // Fall 1: Noch am Tippen? -> Sofort ganzen Text zeigen
      this.finishTyping();
    } else {
      // Fall 2: Text fertig? -> Nächste Nachricht
      this.nextMessage();
    }
  }

  nextMessage() {
    if (!this.currentDialogue) return; // Schutz gegen Aufruf ohne aktiven Dialog

    if (this.currentMessageIndex < this.currentDialogue.messages.length - 1) {
      this.currentMessageIndex++;
      this.renderCurrentMessage();
    } else {
      this.complete();
    }
  }

  skip() {
    // Dialog komplett abbrechen
    this.complete();
  }

  complete() {
    // Save callback before resetting
    const callback = this.onCompleteCallback;

    // Reset state
    this.isShowing = false;
    this.elements.box.classList.add('hidden');
    this.currentDialogue = null;
    this.onCompleteCallback = null;

    // Cleanup
    if (this.typingInterval) {
      clearInterval(this.typingInterval);
      this.typingInterval = null;
    }

    // Restore inventory if it was open before dialogue
    if (this.wasInventoryOpen) {
      const inventoryPanel = document.getElementById('inventory-panel');
      const inventoryToggleBtn = document.getElementById('inventory-toggle-btn-nav');
      if (inventoryPanel) {
        inventoryPanel.classList.remove('hidden');
        if (inventoryToggleBtn) inventoryToggleBtn.classList.add('active');
      }
    }
    this.wasInventoryOpen = false;

    // Execute callback AFTER cleanup (so new dialogue can be shown immediately)
    if (callback) {
      callback();
    }
  }

  dispose() {
    // Stop any active typing
    if (this.typingInterval) {
      clearInterval(this.typingInterval);
      this.typingInterval = null;
    }

    // MEMORY LEAK FIX: Remove event listener
    if (this.hasKeyListener) {
      document.removeEventListener('keydown', this.keydownHandler);
      this.hasKeyListener = false;
    }

    // Reset state
    this.isShowing = false;
    this.currentDialogue = null;
    this.onCompleteCallback = null;

    console.log('[DialogueManager] Disposed');
  }
}
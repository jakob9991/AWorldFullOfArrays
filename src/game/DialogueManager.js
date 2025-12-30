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

    this.initUI();
  }

  // 1. Lade JSON Daten
  async loadDialogues() {
    try {
      const response = await fetch('./src/data/quests/aria_dialogues.json'); // Pfad ggf. anpassen
      const data = await response.json();
      this.dialogues = data.dialogues;
      console.log('✅ [DialogueSystem] Dialoge geladen:', Object.keys(this.dialogues).length);
      return true;
    } catch (error) {
      console.error('❌ [DialogueSystem] Fehler beim Laden:', error);
      return false;
    }
  }

  // 2. Erstelle das moderne UI (DOM-Erstellung)
  initUI() {
    // Falls schon existiert, abbrechen
    if (document.getElementById('dialogue-box')) return;

    // HTML Struktur als Template String für Lesbarkeit
    const htmlStructure = `
      <div class="dialogue-content">
        <div class="avatar-container">
            <div class="avatar-placeholder" id="dlg-avatar">?</div>
        </div>
        <div class="text-container">
            <h4 id="dlg-speaker" class="dialogue-speaker">SYSTEM</h4>
            <p id="dlg-message" class="dialogue-message"></p>
            <div class="dialogue-buttons">
                <button id="dlg-btn-next" class="dialogue-button next">
                    Weiter <span class="btn-icon">▼</span>
                </button>
            </div>
        </div>
        <button id="dlg-btn-close" class="close-dialogue-btn" title="Dialog beenden">✕</button>
      </div>
    `;

    // Container erstellen
    const box = document.createElement('div');
    box.id = 'dialogue-box';
    box.className = 'glass-panel hidden'; // Startet versteckt
    box.innerHTML = htmlStructure;

    // In den UI Layer oder Body einfügen
    const uiLayer = document.getElementById('ui-layer');
    (uiLayer || document.body).appendChild(box);

    // Referenzen speichern (für Performance)
    this.elements.box = box;
    this.elements.avatar = box.querySelector('#dlg-avatar');
    this.elements.speaker = box.querySelector('#dlg-speaker');
    this.elements.message = box.querySelector('#dlg-message');
    this.elements.nextBtn = box.querySelector('#dlg-btn-next');
    this.elements.closeBtn = box.querySelector('#dlg-btn-close');

    // Event Listeners
    this.elements.nextBtn.addEventListener('click', () => this.handleInteract());
    this.elements.closeBtn.addEventListener('click', () => this.skip());
    
    // Globaler Key Listener für Enter/Space/Esc
    document.addEventListener('keydown', (e) => {
      if (!this.isShowing) return;
      if (['Enter', ' ', 'ArrowRight'].includes(e.key)) {
        e.preventDefault(); // Verhindert Scrollen
        this.handleInteract();
      }
      if (e.key === 'Escape') this.skip();
    });
  }

  // 3. Dialog starten
  show(dialogueId, onComplete = null) {
    if (!this.dialogues || !this.dialogues[dialogueId]) {
      console.warn(`[DialogueSystem] ID "${dialogueId}" nicht gefunden.`);
      if(onComplete) onComplete(); 
      return;
    }

    this.currentDialogue = this.dialogues[dialogueId];
    this.currentMessageIndex = 0;
    this.onCompleteCallback = onComplete;
    this.isShowing = true;

    // Box einblenden
    this.elements.box.classList.remove('hidden');
    
    // Erste Nachricht rendern
    this.renderCurrentMessage();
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
    this.isTyping = true;
    let index = 0;
    
    // Bestehendes Interval löschen falls vorhanden
    if (this.typingInterval) clearInterval(this.typingInterval);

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
    clearInterval(this.typingInterval);
    this.elements.message.textContent = this.currentFullText;
  }

  // 6. Interaktion (Weiter Button / Klick)
  handleInteract() {
    if (this.isTyping) {
      // Fall 1: Noch am Tippen? -> Sofort ganzen Text zeigen
      this.finishTyping();
    } else {
      // Fall 2: Text fertig? -> Nächste Nachricht
      this.nextMessage();
    }
  }

  nextMessage() {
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
    this.isShowing = false;
    this.elements.box.classList.add('hidden');
    
    // Cleanup
    if (this.typingInterval) clearInterval(this.typingInterval);
    
    // Callback ausführen
    if (this.onCompleteCallback) {
      this.onCompleteCallback();
      this.onCompleteCallback = null;
    }
    
    this.currentDialogue = null;
  }
}
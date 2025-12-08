// src/game/DialogueManager.js
export default class DialogueManager {
  constructor() {
    this.dialogues = null;
    this.currentDialogue = null;
    this.currentMessageIndex = 0;
    this.isShowing = false;
    this.onCompleteCallback = null;

    // UI Elemente
    this.dialogueBox = null;
    this.speakerName = null;
    this.messageText = null;
    this.continueButton = null;
    this.skipButton = null;

    this.initUI();
    this.loadDialogues();
  }

  // Lade alle Dialoge aus JSON
  async loadDialogues() {
    try {
      const response = await fetch('quests/aria_dialogues.json');
      const data = await response.json();
      this.dialogues = data.dialogues;
      console.log('[DialogueManager] Dialogues loaded:', Object.keys(this.dialogues).length);
      return true;
    } catch (error) {
      console.error('[DialogueManager] Failed to load dialogues:', error);
      return false;
    }
  }

  // Erstelle UI-Elemente
  initUI() {
    // Haupt-Container für Dialogue Box
    this.dialogueBox = document.createElement('div');
    this.dialogueBox.id = 'dialogue-box';
    this.dialogueBox.className = 'dialogue-box hidden';

    // Speaker Name (ARIA)
    this.speakerName = document.createElement('div');
    this.speakerName.className = 'dialogue-speaker';
    this.speakerName.textContent = 'ARIA';

    // Message Text
    this.messageText = document.createElement('div');
    this.messageText.className = 'dialogue-message';

    // Button Container
    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'dialogue-buttons';

    // Continue Button
    this.continueButton = document.createElement('button');
    this.continueButton.className = 'dialogue-button continue';
    this.continueButton.textContent = 'Weiter';
    this.continueButton.addEventListener('click', () => this.nextMessage());

    // Skip Button
    this.skipButton = document.createElement('button');
    this.skipButton.className = 'dialogue-button skip';
    this.skipButton.textContent = 'Überspringen';
    this.skipButton.addEventListener('click', () => this.skip());

    buttonContainer.appendChild(this.continueButton);
    buttonContainer.appendChild(this.skipButton);

    // Zusammenbauen
    this.dialogueBox.appendChild(this.speakerName);
    this.dialogueBox.appendChild(this.messageText);
    this.dialogueBox.appendChild(buttonContainer);

    document.body.appendChild(this.dialogueBox);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (!this.isShowing) return;

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.nextMessage();
      } else if (e.key === 'Escape') {
        this.skip();
      }
    });
  }

  // Zeige einen Dialog
  show(dialogueId, onComplete = null) {
    if (!this.dialogues) {
      console.warn('[DialogueManager] Dialogues not loaded yet');
      return;
    }

    const dialogue = this.dialogues[dialogueId];
    if (!dialogue) {
      console.error(`[DialogueManager] Dialogue not found: ${dialogueId}`);
      return;
    }

    this.currentDialogue = dialogue;
    this.currentMessageIndex = 0;
    this.onCompleteCallback = onComplete;
    this.isShowing = true;

    // Speaker Name setzen
    this.speakerName.textContent = dialogue.speaker || 'ARIA';

    // Erste Message anzeigen
    this.displayCurrentMessage();

    // Box einblenden
    this.dialogueBox.classList.remove('hidden');

    console.log(`[DialogueManager] Showing dialogue: ${dialogueId}`);
  }

  // Zeige die aktuelle Message
  displayCurrentMessage() {
    if (!this.currentDialogue) return;

    const message = this.currentDialogue.messages[this.currentMessageIndex];
    if (!message) return;

    // Text mit Typewriter-Effekt (optional)
    this.messageText.textContent = message.text;

    // Emotion als CSS-Klasse (für zukünftige Animationen)
    this.dialogueBox.setAttribute('data-emotion', message.emotion || 'neutral');

    // Button-Text anpassen
    const isLastMessage = this.currentMessageIndex === this.currentDialogue.messages.length - 1;
    this.continueButton.textContent = isLastMessage ? 'Fertig' : 'Weiter';
  }

  // Nächste Message
  nextMessage() {
    if (!this.currentDialogue) return;

    // Prüfe ob es weitere Messages gibt
    if (this.currentMessageIndex < this.currentDialogue.messages.length - 1) {
      this.currentMessageIndex++;
      this.displayCurrentMessage();
    } else {
      // Dialog beenden
      this.complete();
    }
  }

  // Dialog überspringen
  skip() {
    console.log('[DialogueManager] Dialogue skipped');
    this.complete();
  }

  // Dialog beenden
  complete() {
    this.isShowing = false;
    this.dialogueBox.classList.add('hidden');

    console.log('[DialogueManager] Dialogue completed');

    // Callback-Referenz sichern BEVOR wir resetten
    const callback = this.onCompleteCallback;

    // Reset BEVOR Callback ausgeführt wird
    this.currentDialogue = null;
    this.currentMessageIndex = 0;
    this.onCompleteCallback = null;

    // Callback ausführen (am Ende, damit neuer Dialog starten kann)
    if (callback) {
      callback();
    }
  }

  // Prüfe ob gerade ein Dialog läuft
  isActive() {
    return this.isShowing;
  }

  // Verstecke die Box (ohne Complete)
  hide() {
    this.dialogueBox.classList.add('hidden');
    this.isShowing = false;
  }
}

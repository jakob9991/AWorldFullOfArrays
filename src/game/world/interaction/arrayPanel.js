import gsap from 'gsap';
import { state } from '../../state/state.js';
import { getObjectInFront } from './objectDetection.js';

/**
 * Array Panel Manager
 * Verwaltet das Array Visualisierungs-Panel
 */

export function updateArrayPanelIfNeeded(force = false) {
  if (!state.adam) return;

  const moved = force ||
    state.adam.x !== state.lastArrayPanelX ||
    state.adam.y !== state.lastArrayPanelY ||
    state.adam.direction !== state.lastArrayPanelDirection;

  if (!moved) return;

  updateArrayPanel();

  state.lastArrayPanelX = state.adam.x;
  state.lastArrayPanelY = state.adam.y;
  state.lastArrayPanelDirection = state.adam.direction;
}

export function updateArrayPanel() {
  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);

  // Nur Objekte anzeigen, die ein id-Property besitzen (egal ob removable oder nicht)
  const objectsWithArrays = objects.filter(obj =>
    obj.properties?.some(p => p.name === 'id') &&
    obj.properties?.some(p => p.name === 'items')
  );

  // Quest-Tracking: Objekte wurden gescannt (im Scanner angezeigt)
  if (objectsWithArrays.length > 0 && state.questManager) {
    objectsWithArrays.forEach(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      if (id) {
        state.questManager.onObjectScanned(id);
      }
    });
  }

  const nameEl = document.getElementById('array-object-name');
  const contentEl = document.getElementById('array-content');

  if (!nameEl || !contentEl) return;

  // Inventory immer als erstes hinzufügen
  const objectsToDisplay = [{ name: 'inventory', items: state.inventory || [] }];

  // Dann die Objekte in der Nähe
  objectsToDisplay.push(...objectsWithArrays);

  // Name anzeigen
  if (objectsWithArrays.length > 0) {
    nameEl.textContent = 'Arrays im Blick';
  } else {
    nameEl.textContent = 'Kein Objekt in Reichweite';
  }

  // --- SCHRITT 1: Alte Höhe messen & einfrieren ---
  const oldHeight = contentEl.offsetHeight;
  contentEl.style.height = oldHeight + 'px'; // Fixiert die Höhe, damit nichts springt
  // -----------------------------------------------

  // HTML generieren
  let html = '<div class="array-display">';
  for (let i = 0; i < objectsToDisplay.length; i++) {
    const currentObj = objectsToDisplay[i];
    const objName = currentObj.name || currentObj.type || 'unbekannt';

    html += '<div class="array-block">';
    if (currentObj.items && currentObj.items.length > 0) {
      html += `<div><span class="array-name">${objName}</span> <span class="array-bracket">= [</span></div>`;
      currentObj.items.forEach((item, index) => {
        const isLast = index === currentObj.items.length - 1;

        let displayName;
        if (typeof item === 'string') {
          // Item ist eine ID (von Moebel) - Lookup: ID → Objekt → Name
          const itemObj = state.interactiveObjects.find(o => o.objectId === item);
          displayName = itemObj?.name || state.itemCatalog?.[item]?.name || item;
        } else {
          // Item ist ein Objekt (aus Inventory)
          displayName = item.name;
        }

        html += `<div class="array-item"><span class="array-index">[${index}]</span> "${displayName}"${isLast ? '' : ','}</div>`;
      });
      html += `<div><span class="array-bracket">]</span></div>`;
    } else {
      html += `<div><span class="array-name">${objName}</span> <span class="array-bracket">= [ ]</span></div>`;
    }
    html += '</div>';
  }
  html += '</div>';

  // --- SCHRITT 2: Inhalt tauschen ---
  contentEl.innerHTML = html;

  // --- SCHRITT 3: Neue Höhe messen ---
  // Wir setzen kurz auf 'auto', damit der Browser berechnet, wie groß es sein MUSS
  contentEl.style.height = 'auto';
  const newHeight = contentEl.offsetHeight;

  // --- SCHRITT 4: Animieren (nur wenn sich Größe ändert) ---
  if (oldHeight !== newHeight) {
    gsap.fromTo(contentEl,
      { height: oldHeight }, // Start: Die alte eingefrorene Höhe
      {
        height: newHeight,   // Ziel: Die neue gemessene Höhe
        duration: 0.4,       // Dauer
        ease: "power2.out",  // Fühlt sich natürlich an beim Bremsen
        onComplete: () => {
          // WICHTIG: Am Ende wieder auf 'auto' stellen,
          // damit das Fenster bei Browser-Resize reagiert
          contentEl.style.height = 'auto';
        }
      }
    );
  } else {
    // Wenn Höhe gleich geblieben ist, sicherstellen, dass 'auto' gesetzt ist
    contentEl.style.height = 'auto';
  }
}

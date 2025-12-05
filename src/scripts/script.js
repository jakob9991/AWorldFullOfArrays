import Character from '../entities/Character.js';
import { EditorView, basicSetup } from '@codemirror/basic-setup';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';

const canvas = document.getElementById('game-world');
const ctx = canvas.getContext('2d');

// --- 1. GLOBALE VARIABLEN (Wichtig!) ---

let mapData = null;
let adam = null;
const keys = {}; 
const loadedImages = [];
let isEditorFocused = false; 

// --- 2. KONFIGURATION ---
const mapFile = '/maps/bedroom.tmj';
const tilesetFolder = '/tileset/';

const myNewImages = [
    "interiors.png",     
    "boden_waende.png",
    "interiors_2.png",   
];

async function init() {
    try {
        const response = await fetch(mapFile);
        // mapData wird hier der globalen Variable zugewiesen (kein const davor!)
        mapData = await response.json();
        
        // Canvas Größe setzen
        canvas.width = mapData.width * mapData.tilewidth;
        canvas.height = mapData.height * mapData.tileheight;

        console.log("Map geladen. Lade Bilder...");
        await loadMyImages();
        
       
        adam = new Character(100, 100);
        
        console.log("Bilder geladen. Start Game Loop...");
        gameLoop();

    } catch (error) {
        console.error("Fehler:", error);
    }
}

function gameLoop() {
    // Sicherheit: Nur laufen, wenn Map da ist
    if (!mapData) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawMap(mapData);

    if (adam) {
        // Nur updaten wenn der Editor NICHT fokussiert ist
        if (!isEditorFocused) {
            adam.update(keys);
        }

        adam.draw(ctx);
    }

    requestAnimationFrame(gameLoop);
}

function loadMyImages() {
    const promises = myNewImages.map((filename, index) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.src = tilesetFolder + filename;

            img.onload = () => {
                loadedImages[index] = img; 
                resolve();
            };
            img.onerror = () => {
                console.error("Konnte Bild nicht finden:", img.src);
                reject();
            };
        });
    });
    return Promise.all(promises);
}

function drawMap(mapData) {
    const tileW = mapData.tilewidth;
    const tileH = mapData.tileheight;

    mapData.layers.forEach(layer => {
        if (layer.type === 'tilelayer' && layer.data) {
            layer.data.forEach((gid, index) => {
                const cleanID = gid & 0x1FFFFFFF; 
                if (cleanID === 0) return; 

                let tilesetIndex = -1;
                let tilesetConfig = null;

                for (let i = mapData.tilesets.length - 1; i >= 0; i--) {
                    if (cleanID >= mapData.tilesets[i].firstgid) {
                        tilesetIndex = i;
                        tilesetConfig = mapData.tilesets[i];
                        break;
                    }
                }

                if (tilesetIndex !== -1 && loadedImages[tilesetIndex]) {
                    const img = loadedImages[tilesetIndex];
                    const localID = cleanID - tilesetConfig.firstgid;
                    const tilesetColumns = Math.floor(tilesetConfig.imagewidth / tileW);

                    const srcCol = localID % tilesetColumns;
                    const srcRow = Math.floor(localID / tilesetColumns);

                    const destCol = index % layer.width;
                    const destRow = Math.floor(index / layer.width);

                    ctx.drawImage(
                        img, 
                        srcCol * tileW, srcRow * tileH, tileW, tileH, 
                        destCol * tileW, destRow * tileH, tileW, tileH
                    );
                }
            });
        }
    });
}

// Event Listener füllen das 'keys' Objekt
window.addEventListener('keydown', (e) => {
    keys[e.key] = true;
});
window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// --- CODEMIRROR 6 EDITOR SETUP ---
let editor;


function initEditor() {
    const editorContainer = document.getElementById('code-editor');

    if (!editorContainer) {
        console.error('Editor Container nicht gefunden!');
        return;
    }

    editor = new EditorView({
       
        extensions: [
            basicSetup,
            javascript(),
            oneDark
        ],
        parent: editorContainer
    });

    // Event Listener für Editor-Fokus
    editorContainer.addEventListener('focusin', () => {
        isEditorFocused = true;
        console.log('Editor fokussiert - Charakterbewegung deaktiviert');
    });

    editorContainer.addEventListener('focusout', () => {
        isEditorFocused = false;
        console.log('Editor nicht mehr fokussiert - Charakterbewegung aktiviert');
    });

    console.log('Editor initialisiert!');
}

// Funktion zum Ausführen des Codes
function executeCode() {
    if (!editor) {
        console.error('Editor noch nicht initialisiert!');
        return;
    }

    // Code aus dem Editor holen
    const code = editor.state.doc.toString();

    try {
        console.log('Code wird ausgeführt:', code);
        // Code in einer isolierten Umgebung ausführen
        // eslint-disable-next-line no-new-func
        const executeFunction = new Function('adam', 'mapData', 'canvas', 'ctx', code);
        executeFunction(adam, mapData, canvas, ctx);
        console.log('Code erfolgreich ausgeführt!');
    } catch (error) {
        console.error('Fehler beim Ausführen des Codes:', error);
    }
}

// Editor nach DOM-Load initialisieren
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initEditor();

        // Execute Button Event Listener
        const executeBtn = document.getElementById('execute-button');
        if (executeBtn) {
            executeBtn.addEventListener('click', executeCode);
        }
    });
} else {
    initEditor();

    // Execute Button Event Listener
    const executeBtn = document.getElementById('execute-button');
    if (executeBtn) {
        executeBtn.addEventListener('click', executeCode);
    }
}

init();
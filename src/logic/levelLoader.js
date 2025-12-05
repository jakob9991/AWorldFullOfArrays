// src/data/levelLoader.js

export async function loadLevel(levelName) {
  const path = `/src/data/levels/${levelName}.json`;

  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Level nicht gefunden: ${path}`);

    const levelData = await res.json();
    return levelData;

  } catch (err) {
    console.error("Level konnte nicht geladen werden:", err);
    return null;
  }
}

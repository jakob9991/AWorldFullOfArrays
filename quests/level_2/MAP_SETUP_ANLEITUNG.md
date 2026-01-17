# Level 2 - Map Setup Anleitung

## Übersicht
Diese Datei beschreibt alle Änderungen, die du in der Tiled Map (`public/maps/HausV9(6).tmj`) vornehmen musst, damit Level 2 funktioniert.

---

## Benötigte Objekte in der Küche

### 1. kitchen_table_01 (Tisch mit Gläsern)
**Typ:** Container (Array)
**Array-Inhalt:** `["kaffeetasse", "weinglas"]`

**So erstellst du es in Tiled:**
1. Platziere das Tisch-Objekt in der Küche
2. Füge Custom Properties hinzu:
   - `id` (string): `kitchen_table_01`
   - `name` (string): `tisch`
   - `items` (string): `["kaffeetasse", "weinglas"]`
   - `interactable` (bool): `true`

**Wird benötigt für:**
- Quest 5: shift() lernen (Kaffetasse vom Anfang entfernen)
- Quest 6: unshift() lernen (Kaffetasse vorne in die Spuehle setzen)

---

### 2. kitchen_freezer_01 (Kühlschrank)
**Typ:** Container (Array - anfangs LEER)
**Array-Inhalt:** `[]` (Start), später `["milch"]`

**So erstellst du es in Tiled:**
1. Platziere das Kühlschrank-Objekt
2. Füge Custom Properties hinzu:
   - `id` (string): `kitchen_freezer_01`
   - `name` (string): `kuehlschrank`
   - `items` (string): `[]`
   - `interactable` (bool): `true`

**Wird benötigt für:**
- Quest 4: includes() lernen + Milch organisieren

---
### 3. kitchen_sink_01 (Spuehle)
**Typ:** Container (Array)
**Array-Inhalt:** `["teller"]` (oder ein anderes Item, das bereits drin ist)

**So erstellst du es in Tiled:**
1. Platziere die Spuehle in der Kueche
2. Fuege Custom Properties hinzu:
   - `id` (string): `kitchen_sink_01`
   - `name` (string): `spuehle`
   - `items` (string): `["teller"]`
   - `interactable` (bool): `true`

**Wird benoetigt fuer:**
- Quest 6: unshift() lernen (Kaffetasse vorne in die Spuehle setzen)

---


### 4. kitchen_wardrobe_01 (Fach mit Pfanne)
**Typ:** Container (Array)
**Array-Inhalt:** `["pfanne"]`

**So erstellst du es in Tiled:**
1. Prüfe ob bereits vorhanden (sollte bereits existieren als "fach")
2. Falls nicht korrekt konfiguriert, ändere Properties:
   - `id` (string): `kitchen_wardrobe_01`
   - `name` (string): `fach`
   - `items` (string): `["pfanne"]`
   - `interactable` (bool): `true`

**WICHTIG:** Das items-Array sollte `["pfanne"]` enthalten (String), nicht `["kitchen_pan_01"]` (Object-ID)!

**Wird benötigt für:**
- Quest 3: indexOf() lernen (Position der Pfanne finden)

---

### 5. kitchen_milkglass_01 (Milchglas - REMOVABLE)
**Typ:** Removable Item (wird aufgehoben)
**Array-Inhalt:** `["milch"]`

**So erstellst du es in Tiled:**
1. Platziere als neues Objekt (z.B. auf einem Tisch)
2. Füge Custom Properties hinzu:
   - `objectId` (string): `kitchen_milkglass_01`
   - `name` (string): `milch`
   - `items` (string): `["milch"]`
   - `removable` (bool): `true`
   - `interactable` (bool): `true`
   - `gid` (int): [Tileset GID für Milchglas-Sprite]

**Wird benötigt für:**
- Quest 4: Milch aufheben mit .pop() und in Kühlschrank mit .push()

---

### 6. kitchen_boilingpot_01 (Kochtopf auf Boden)
**Typ:** Container (Array - anfangs LEER)
**Array-Inhalt:** `[]` (Start), später `["pasta", "wasser"]`

**So erstellst du es in Tiled:**
1. Platziere Kochtopf-Objekt auf dem Boden
2. Füge Custom Properties hinzu:
   - `id` (string): `kitchen_boilingpot_01`
   - `name` (string): `kochtopf`
   - `items` (string): `[]`
   - `interactable` (bool): `true`

**Wird benötigt für:**
- Quest 7 (Finale): Pasta + Wasser reinlegen

---

### 7. kitchen_water_01 (Wasser - REMOVABLE) ⭐ NEU ERSTELLEN
**Typ:** Removable Item (wird aufgehoben)
**Array-Inhalt:** `["wasser"]`

**So erstellst du es in Tiled:**
1. Erstelle neues Objekt (z.B. bei der Spüle oder Wasserhahn)
2. Füge Custom Properties hinzu:
   - `objectId` (string): `kitchen_water_01`
   - `name` (string): `wasser`
   - `items` (string): `["wasser"]`
   - `removable` (bool): `true`
   - `interactable` (bool): `true`
   - `gid` (int): [Tileset GID für Wasser-Sprite]

**Wird benötigt für:**
- Quest 7 (Finale): Wasser aufheben und in Kochtopf legen

**WICHTIG:** Du musst evtl. ein neues Sprite für Wasser erstellen oder ein bestehendes verwenden (z.B. ein Glas mit Wasser, eine Flasche, etc.)

---

## Zusammenfassung: Was muss UNBEDINGT gemacht werden?

### ✅ Bereits vorhanden (nur prüfen und ggf. korrigieren):
- ✅ kitchen_wardrobe_01 (fach mit Pfanne) - existiert bereits, aber `items` muss auf `["pfanne"]` geändert werden (aktuell ist es `["kitchen_pan_01"]`)

### ⭐ NEU erstellen:
1. **kitchen_table_01** - Tisch mit `["kaffeetasse", "weinglas"]`
2. **kitchen_freezer_01** - Leerer Kühlschrank `[]`
4. **kitchen_milkglass_01** - Removable Milchglas `["milch"]`
5. **kitchen_boilingpot_01** - Leerer Kochtopf `[]`
6. **kitchen_water_01** - Removable Wasser `["wasser"]` ⚠️ Sprite nötig!

---

## Hinweise zur bedroom01_wardrobe_01

**Pasta muss noch in der Kommode sein!**

Quest 2 holt die Pasta aus dem Schlafzimmer (bedroom01_wardrobe_01).

Stelle sicher dass:
- Die Kommode im Schlafzimmer noch `["socken", "pasta"]` enthält
- Oder nach Level 1 nur noch `["socken"]` wenn Pasta bereits entfernt wurde
- Falls Pasta schon fehlt, musst du sie manuell wieder hinzufügen

**Check:** Nach Level 1 sollte die Pasta IN der Kommode sein (wurde ja mit .push() zurückgelegt)

---

## Custom Properties Referenz

Für alle interaktiven Objekte brauchst du diese Properties:

```
id oder objectId (string) - Eindeutige ID für Quests
name (string) - Array-Variablenname im Code
items (string) - JSON-Array als String, z.B. '["item1", "item2"]'
interactable (bool) - true
removable (bool) - true für aufhebbare Items, sonst false
gid (int) - Tileset GID (nur für removable Items)
```

---

## Testing Checklist

Nach dem Bearbeiten der Map, teste:

1. [ ] Level 1 abschließen
2. [ ] Level 2 startet automatisch in Küche
3. [ ] Quest 1: Array-Erstellung funktioniert
4. [ ] Quest 2: Pasta kann aus Schlafzimmer geholt werden
5. [ ] Quest 3: Fach mit Pfanne kann gescannt werden, indexOf() funktioniert
6. [ ] Quest 4: Kühlschrank leer, Milchglas kann aufgehoben werden, Milch in Kühlschrank legen
7. [ ] Quest 5: Tisch mit 2 Gläsern, shift() entfernt erste Tasse
8. [ ] Quest 6: Spuehle hat anderes Item, unshift() setzt Kaffetasse vorne rein
9. [ ] Quest 7: Wasser kann gefunden werden, Pasta + Wasser in Kochtopf

---

## Fehlersuche

**Problem:** Objekt wird nicht erkannt
- Prüfe `id` oder `objectId` Property
- Prüfe `interactable: true`
- Prüfe Layer: Muss im Object Layer sein

**Problem:** Array ist leer obwohl items gesetzt
- Prüfe Syntax: `["item1", "item2"]` mit Anführungszeichen
- Prüfe dass es ein String ist, nicht ein Array-Type in Tiled

**Problem:** Item kann nicht aufgehoben werden
- Prüfe `removable: true`
- Prüfe `gid` ist gesetzt (Sprite)
- Prüfe dass Item als einzelnes Array deklariert ist: `["itemname"]`

---

## Fertig?

Wenn alle Objekte erstellt sind:
1. Speichere die Map in Tiled
2. Exportiere als `.tmj` (falls nötig)
3. Starte das Spiel und teste Level 2!

Bei Problemen: Checke die Browser-Console auf Fehler.

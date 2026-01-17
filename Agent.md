# Agent.md - A World Full of Arrays

## Project Summary
Browser RPG that teaches JavaScript arrays by interacting with furniture and items. Canvas rendering, CodeMirror editor, and a quest-driven flow.

## Run / Build
- Dev: `npm run dev` (Vite)
- Build: `npm run build`
- Preview: `npm run preview`

## Entry Points
- `src/main.js` bootstraps managers, editor, code runner, perf overlay, then calls `initWorld`.
- `game.html` is the main game page (canvas + UI panels).
- `index.html` landing page, `mainMenu.html` main menu.

## Core Runtime
- Global state: `src/game/core/state/state.js` (single source of truth).
- World init: `src/game/core/world.js` (map load, managers, player spawn, quests/dialogues, inventory UI, scene transition, game loop).
- Game loop: `src/game/features/world/render/gameLoop.js`.
- Rendering: `src/game/features/world/render/rendering.js`.
- Scene transitions: `src/game/SceneTransition.js`.

## Systems and Managers
- Save slots: `src/game/core/state/SaveManager.js` (localStorage scoped slots).
- World persistence: `src/game/core/state/WorldStateManager.js` (inventory, containers, itemCatalog).
- Settings: `src/game/core/state/SettingsManager.js` (volume, text speed, toggles).
- Camera: `src/game/core/systems/CameraManager.js`.
- Audio: `src/game/core/systems/AudioManager.js`.
- Collision and spatial index: `src/game/core/utils/collision.js`, `src/game/core/utils/spatialIndex.js`.
- Perf overlay: `src/game/core/utils/perf.js` (Alt+P).
- Canvas resize: `src/game/core/utils/resize.js`.

## Code Execution
- Editor: `src/game/features/code/ui/editor.js` (CodeMirror).
- Execution: `src/game/features/code/systems/codeRunner.js` (Ctrl+Enter or execute button).
- Context: `src/game/features/code/systems/CodeContext.js` (registered variables from scans).
- Per-furniture code: `src/game/features/code/systems/FurnitureCodeManager.js`.
- Diff/validation: `src/game/features/code/systems/CodeStateDiff.js`.
- Safety: user code blocks `window`, `document`, `eval`, `Function`, `fetch`, storage APIs.

## Quests and Dialogue
- Quest logic: `src/game/features/quests/state/QuestManager.js`.
- Quest data: `quests/level_1/*_quests.json`.
- Dialogue data: `quests/level_1/*_dialogues.json`.
- Phase types in use: dialogue, code_challenge, collect_item, wait_for_interaction, place_item, scan_objects, wait_for_scan, array_manipulation, ui_highlight, open_panel, keyboard_prompt, wait_for_button_click, movement_tutorial.

## Items and Interaction
- Detection + scans: `src/game/features/items/interaction/objectDetection.js`.
- Array panel + code variables: `src/game/features/items/interaction/arrayPanel.js`.
- Interaction handler: `src/game/features/items/interaction/interactionHandler.js`.
- Inventory placement helper: `src/game/features/items/interaction/inventory.js`.
- Item moves: `src/game/features/items/systems/moveItem.js`.
- Visual moves: `src/game/features/items/render/VisualItemMover.js`.

## Rooms
- Room config: `src/game/features/rooms/config/RoomConfig.js`.
- Room manager: `src/game/features/rooms/state/RoomManager.js`.
- Doors: `src/game/features/rooms/systems/DoorSystem.js`.

## UI
- Controls: `src/ui/UIControls.js`.
- Inventory UI: `src/ui/InventoryUI.js`.
- Quest log: `src/ui/QuestLogUI.js`.
- Hints: `src/ui/HintSystem.js`.
- Highlights: `src/ui/UIHighlighting.js`.
- Styles: `src/styles/*.css`.

## Controls (In-Game)
- Move: WASD or arrow keys.
- Interact: E or Enter (quests and object triggers).
- Double Enter: place first inventory item in front of player.
- Run code: Ctrl+Enter.
- Perf overlay: Alt+P.

## Data and Assets
- Maps: `public/maps/*.tmj` (Tiled).
- Tilesets: `public/tilesets/*.tsj`.
- Images: `public/images/*`.
- Audio and sprites: `src/assets/*`.

## Common Changes
- Change map/spawn: `src/game/core/config/gameConfig.js`.
- Add quest/dialogue: add new JSON in `quests/level_1/`.
- Add a room: update `src/game/features/rooms/config/RoomConfig.js` and map layers.

## Notes
- Main state is `src/game/core/state/state.js`. `src/game/world/state.js` appears unused.

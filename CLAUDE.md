# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Wordbox FR is a French word game (similar to Boggle) where players find words by connecting adjacent letters on a grid. The game is live at wordboxfr.fr.

## Development

This is a **vanilla JavaScript project with ES modules** - no build tools, bundlers, or package managers. To develop:

1. Serve the directory with any static HTTP server (e.g., `npx serve`, Python's `http.server`, VS Code Live Server)
2. Open `index.html` in a browser
3. The dictionary file `dictionnaire.json` (~5MB) must be accessible at the root

## Architecture

The codebase uses ES modules with a clear separation of concerns:

```
script.js          → Entry point, imports all modules
config.js          → Constants: grid configs, Supabase credentials, game durations
state.js           → Centralized game state (reactive getters/setters pattern)
dom.js             → All DOM element references (exported constants)
game.js            → Main game logic: initialization, validation, game modes
grid.js            → Grid rendering, generation algorithms, drag handlers
chrono.js          → Timer/countdown functionality
ui.js              → UI updates, theme system, settings modal, analysis charts
leaderboard.js     → Supabase integration: scores, rankings, player stats
player.js          → Player authentication and profile management
utils.js           → Helpers: letter generation, word scoring, DFS word finder
```

### State Management

All game state flows through `state.js` which exports a `state` object with getters/setters. The `foundWords` Set is exported separately for direct mutation. Key state properties:
- Grid: `gridSize`, `gridData`, `cachedSolutions`
- Game flow: `isExpertMode`, `isFunMode`, `isCustomGame`, `isChallengeActive`
- Scoring: `currentScore`, `isRankedEligible`, `isChronoGame`

### Game Modes

- **4x4 / 5x5**: Standard modes with optional ranked timer (90s)
- **Expert 3x3**: Curated grids from `EXPERT_GRIDS` in config.js, 120s timer
- **Sprint 2x2**: Rapid-fire mode using `FUN_COMBOS`, 120s total, auto-advance on completion

### Word Validation

The DFS algorithm in `utils.js:findAllWords()` uses prefix pruning via the `PREFIXES` Set (built at dictionary load time) for efficient traversal. Words must be 4+ letters.

### Backend (Supabase)

Tables: `leaderboard_3x3`, `scores_chrono`, `word_finds`, `global_ranking` (view)

Player authentication uses a simple pseudo + 4-digit code system managed in `player.js`.

## Key Implementation Details

- **Diagonal tolerance**: The drag system in `game.js:addToPath()` implements dead zones for touch input on 4x4/5x5 grids to prevent accidental diagonal selections
- **Theme system**: CSS variables controlled via `ui.js`, persisted to localStorage with key prefix `wb_`
- **Grid presets**: Different default settings for 4x4 vs 5x5 modes (scale, gap, tolerance, vertical offset)
- **"QU" handling**: Q is always rendered as "QU" in the grid (French convention)

## Language

All UI text and comments are in French. The dictionary contains French words only.

## Règles de sécurité (OBLIGATOIRES)

- Ne jamais réécrire un fichier entier
- Ne jamais faire de refactorisation globale
- Modifier uniquement le strict minimum nécessaire
- **Avant de coder : répéter l'instruction de l'utilisateur pour confirmer la compréhension**
- **Si un point est flou ou si une question est importante : la poser AVANT de modifier les fichiers**
- Ne retourner que les diffs ou les fonctions modifiées
- Ne pas renommer les fichiers ni les variables
- Priorité mobile (utilisation téléphone avant tout)
- Une seule tâche à la fois
- Demander confirmation avant toute modification
- Parler en français avec l'utilisateur

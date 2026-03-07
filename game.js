// ==========================================
// === LOGIQUE PRINCIPALE DU JEU ===
// ==========================================

import { 
  CHRONO_DURATIONS, 
  DICT_URL, 
  FUN_COMBOS, 
  BODY_RANKED_RESULTS_CLASS 
} from './config.js';
import { state, DICTIONARY, PREFIXES, foundWords } from './state.js';
import {
  gridEl, wordDisplay, feedbackEl, listEl, scoreDisplayEl, scoreCompEl,
  listTitleEl, filterInput, newGridBtn, replayBtn, createGridBtn, funBtn,
  help2x2Btn, globalStatsBtn, solveBtn, validateCustomBtn, passBtn,
  backToHomeBtn, btn4x4, btn5x5, rankedToggleBtn, topExpertBtn,
  gridScaleRange, gridGapRange, diagonalToleranceRange, gridVerticalOffset, gridVerticalOffsetValue, helpModal, helpGridList, closeHelpBtn,
  statsModal, closeStatsBtn, statsTabGlobal, statsTabPlayer, statsTabFavorites, statsModeFilters,
  statsMySummary, statsWordList, totalWordsVal, uniqueWordsVal, onlineScoreModal,
  modalScoreMsg, onlinePseudoInput, btnIgnoreScore, btnSendScore,
  noBacktrackCheckbox
} from './dom.js';
import { generateGridData, generateExpertGrid, loadFunGrid as loadFunGridData, renderGrid, resizeCanvas, setDragHandlers, setupDragListeners, clearCanvas, drawPath } from './grid.js';
import { stopTimer, startTimer, setEndChallengeCallback } from './chrono.js';
import { showFeedback, updateScoreDisplay, updateRankedUI, setHomeMode, setRankedModeUI, setRankedResultsMode } from './ui.js';
import { getWordPoints, findAllWords, generateNewGameId } from './utils.js';
import { logWordFind, maybeOfferExpertScore, sendExpertScore, loadExpertLeaderboard, loadGlobalRanking, setStatsTab, loadGlobalStats, loadPlayerStats, getPLAYER_ID, sendPendingScores, fetchPlayerFavorites, isFavorite, addFavorite, removeFavorite } from './leaderboard.js';
import { show3x3Analysis } from './ui.js';
import { initSounds, playSelection, playSuccess, vibrateSelect, vibrateSuccess, vibrateError } from './sounds.js';

// Valeurs par défaut des presets
const PRESET_4X4 = {
  scale: 108,
  gap: 18,
  tolerance: 31,
  verticalOffset: -30
};

const PRESET_5X5 = {
  scale: 113,
  gap: 13,
  tolerance: 39,
  verticalOffset: -40
};

// Tracking pour analyse 3x3
let gameStartTime = null;
let wordEvents = [];

// État pour la tolérance diagonale
let diagonalToleranceValue = 0; // 0-100

// État pour bloquer le retour en arrière
let noBacktrackEnabled = false;

// Mode Focus (UI seulement)
let isFocusModeEnabled = false;

// Mode actuel
export function getCurrentMode() {
  if (state.isFunMode) return "fun2x2";
  if (state.isExpertMode) return "expert3x3";
  if (state.isCustomGame) return "custom";
  if (state.gridSize === 4) return "4x4";
  if (state.gridSize === 5) return "5x5";
  return "unknown";
}

// Reset état du jeu
export function resetGameState() {
  document.body.classList.remove(BODY_RANKED_RESULTS_CLASS);
  document.body.classList.remove("ranked-active");
  document.body.classList.remove("fun-mode-active");
  document.body.classList.remove("expert-mode-active");
  document.body.classList.remove("solution-mode");
  state.isEditing = false;
  state.isCustomGame = false;
  state.isFunMode = false;
  state.isExpertMode = false;
  foundWords.clear();
  state.cachedSolutions = null;
  state.solutionMode = false;
  state.currentScore = 0;
  state.selectionPath = [];
  state.isChallengeActive = false;
  state.isChronoGame = false;
  state.isRankedEligible = false;
  state.hasOfferedScore = false;
  state.isReplayMode = false;

  state.currentChronoMode = null;
  
  // Réinitialiser le tracking 3x3
  gameStartTime = null;
  wordEvents = [];
  
  updateRankedUI();

  if (wordDisplay) wordDisplay.textContent = "";
  if (feedbackEl) {
    feedbackEl.className = "feedback";
    feedbackEl.textContent = "";
  }
  state.gameSolved = false;
  if (filterInput) filterInput.value = "";
  if (listTitleEl) listTitleEl.textContent = "Score Actuel";
  if (scoreCompEl) scoreCompEl.textContent = "";
  updateScoreDisplay(state.currentScore);
  updateWordList();

  if (gridEl) gridEl.style.gridTemplateColumns = "repeat(" + state.gridSize + ", 1fr)";

  if (solveBtn) {
    solveBtn.textContent = "Voir solutions";
    solveBtn.disabled = false;
  }
}

// Chargement dictionnaire
export function loadDictionary() {
  console.log("Chargement du dictionnaire...");
  fetch(DICT_URL)
    .then((response) => {
      if (!response.ok) throw new Error("Fichier introuvable");
      return response.json();
    })
    .then((words) => {
      for (const w of words) {
        if (typeof w === "string" && w.length >= 2) {
          const clean = w.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          DICTIONARY.add(clean);
          for (let i = 1; i <= clean.length; i++) {
            PREFIXES.add(clean.substring(0, i));
          }
        }
      }
      state.dictionaryLoaded = true;
      if (feedbackEl) {
        feedbackEl.textContent = "Prêt !";
        feedbackEl.className = "feedback visible valid";
        setTimeout(() => (feedbackEl.className = "feedback"), 1000);
      }
      initGame();
    })
    .catch((err) => {
      console.error("Erreur chargement dictionnaire:", err);
      state.dictionaryLoaded = false;
      if (feedbackEl) {
        feedbackEl.textContent = "Dico indisponible (mode libre)";
        feedbackEl.className = "feedback visible invalid";
        setTimeout(() => (feedbackEl.className = "feedback"), 1500);
      }
      initGame();
    });
}

// Initialisation du jeu
export function initGame() {
  stopTimer();
  resetGameState();
  
  // Cacher le bouton graphique si visible
  if (graph3x3Btn) {
    graph3x3Btn.style.display = "none";
  }

  state.currentGameId = generateNewGameId();

  if (newGridBtn) newGridBtn.style.display = "block";
  if (replayBtn) replayBtn.style.display = "block";
  if (createGridBtn) createGridBtn.style.display = "block";
  if (funBtn) funBtn.style.display = "block";
  if (help2x2Btn) help2x2Btn.style.display = "block";
  if (globalStatsBtn) globalStatsBtn.style.display = "block";
  if (solveBtn) solveBtn.style.display = "block";
  if (validateCustomBtn) validateCustomBtn.style.display = "none";
  if (passBtn) passBtn.style.display = "none";

  if (gridEl) {
    gridEl.classList.remove("fun-grid");
    gridEl.classList.remove("expert-grid");
  }

  state.gridData = generateGridData(state.gridSize);

  renderGrid();
  setTimeout(() => { resizeCanvas(); }, 100);

  state.isChronoGame = false;
  state.isRankedEligible = false;
  state.currentChronoMode = null;

  if (!state.isFunMode && !state.isExpertMode && !state.isCustomGame) {
    const modeName = getCurrentMode();
    if (state.isTimedModeEnabled && (state.gridSize === 4 || state.gridSize === 5)) {
      const duration = CHRONO_DURATIONS[modeName] || CHRONO_DURATIONS["4x4"];
      startTimer(duration);
      state.isChallengeActive = true;
      state.isChronoGame = true;
      state.isRankedEligible = true;
      state.currentChronoMode = modeName;
      state.challengeModeName = "ranked-" + modeName;
      setRankedModeUI(true);
      
      // Initialiser le tracking pour l'analyse 4x4/5x5 ranked
      gameStartTime = performance.now();
      wordEvents = [];
    }
  }
  updateRankedUI();
}

// Rejouer
export function replayGrid() {
  if (state.isEditing) return;

  // Marquer comme mode replay (pas d'enregistrement stats)
  state.isReplayMode = true;

  document.body.classList.remove(BODY_RANKED_RESULTS_CLASS);
  document.body.classList.remove("solution-mode");
  state.solutionMode = false;
  state.gameSolved = false;

  state.isChronoGame = false;
  state.isRankedEligible = false;
  state.currentChronoMode = null;
  state.isChallengeActive = false;
  state.hasOfferedScore = false;

  
  const mainContainer = document.querySelector(".main-container");
  const gameArea = document.querySelector(".game-area");
  const scorePanel = document.querySelector(".score-panel");
  const gridWrapper = document.querySelector(".grid-wrapper");
  const rankedStack = document.querySelector(".ranked-stack");
  
  if (mainContainer && scorePanel && rankedStack && rankedStack.contains(scorePanel)) {
    mainContainer.appendChild(scorePanel);
  }
  
  if (gameArea && gridWrapper && rankedStack && rankedStack.contains(gridWrapper)) {
    gameArea.insertBefore(gridWrapper, gameArea.querySelector(".action-buttons"));
  }
  
  if (gridWrapper) {
    gridWrapper.style.transform = "";
    gridWrapper.style.marginBottom = "";
    gridWrapper.style.marginTop = "";
  }
  
  setHomeMode();
  updateRankedUI();

  foundWords.clear();
  state.cachedSolutions = null;
  state.currentScore = 0;
  state.selectionPath = [];
  if (wordDisplay) wordDisplay.textContent = "";
  if (filterInput) filterInput.value = "";
  if (listTitleEl) listTitleEl.textContent = "Score Actuel";
  if (scoreCompEl) scoreCompEl.textContent = "";
  updateScoreDisplay(state.currentScore);
  updateWordList();
  renderGrid();
  setTimeout(resizeCanvas, 50);
  showFeedback("Grille réinitialisée", "valid");
}

// Appliquer les valeurs par défaut selon le mode (4×4 ou 5×5 uniquement)
// Appliquer un preset complet
function applyPreset(preset) {
  if (gridScaleRange) {
    gridScaleRange.value = preset.scale;
    applyGridScale(preset.scale);
    const gridScaleValue = document.getElementById("gridScaleValue");
    if (gridScaleValue) gridScaleValue.textContent = preset.scale + "%";
  }
  
  if (gridGapRange) {
    gridGapRange.value = preset.gap;
    applyGridGap(preset.gap);
    const gridGapValue = document.getElementById("gridGapValue");
    if (gridGapValue) gridGapValue.textContent = preset.gap + "px";
  }
  
  if (diagonalToleranceRange) {
    diagonalToleranceRange.value = preset.tolerance;
    applyDiagonalTolerance(preset.tolerance);
    const diagonalToleranceValue = document.getElementById("diagonalToleranceValue");
    if (diagonalToleranceValue) diagonalToleranceValue.textContent = preset.tolerance + "%";
  }
  
  if (gridVerticalOffset) {
    gridVerticalOffset.value = preset.verticalOffset;
    applyGridVerticalOffset(preset.verticalOffset);
  }
  
  showFeedback("Preset appliqué ✓", "valid");
}

// Réinitialiser aux valeurs par défaut (selon le mode actuel)
function resetToDefaults() {
  if (state.gridSize !== 4 && state.gridSize !== 5) return;
  const preset = state.gridSize === 4 ? PRESET_4X4 : PRESET_5X5;
  applyPreset(preset);
  showFeedback("Réglages réinitialisés", "valid");
}

// Charger les paramètres pour un mode spécifique
function loadSettingsForMode(size) {
  // Ne pas toucher au 3×3
  if (size !== 4 && size !== 5) return;

  const preset = size === 4 ? PRESET_4X4 : PRESET_5X5;

  // Charger chaque paramètre (ou utiliser le preset si non défini)
  const savedScale = localStorage.getItem("wb_gridScale_" + size);
  const savedGap = localStorage.getItem("wb_gridGap_" + size);
  const savedTolerance = localStorage.getItem("wb_diagonalTolerance_" + size);
  const savedOffset = localStorage.getItem("wb_gridVerticalOffset_" + size);

  const scale = savedScale !== null ? parseInt(savedScale) : preset.scale;
  const gap = savedGap !== null ? parseInt(savedGap) : preset.gap;
  const tolerance = savedTolerance !== null ? parseInt(savedTolerance) : preset.tolerance;
  const offset = savedOffset !== null ? parseInt(savedOffset) : preset.verticalOffset;

  // Appliquer les valeurs (sans re-sauvegarder)
  applyGridScale(scale, false);
  applyGridGap(gap, false);
  applyDiagonalTolerance(tolerance, false);
  applyGridVerticalOffset(offset, false);

  // Mettre à jour les sliders
  if (gridScaleRange) {
    gridScaleRange.value = scale;
    const gridScaleValue = document.getElementById("gridScaleValue");
    if (gridScaleValue) gridScaleValue.textContent = scale + "%";
  }
  if (gridGapRange) {
    gridGapRange.value = gap;
    const gridGapValue = document.getElementById("gridGapValue");
    if (gridGapValue) gridGapValue.textContent = gap + "px";
  }
  if (diagonalToleranceRange) {
    diagonalToleranceRange.value = tolerance;
    const tolValue = document.getElementById("diagonalToleranceValue");
    if (tolValue) tolValue.textContent = tolerance + "%";
  }
  if (gridVerticalOffset) {
    gridVerticalOffset.value = offset;
    if (gridVerticalOffsetValue) gridVerticalOffsetValue.textContent = offset + "px";
  }

  // cellFontScale : 5x5 = 100%, 4x4 = 130%
  const defaultFontScale = size === 5 ? 100 : 130;
  const savedFontScale = localStorage.getItem("wb_cellFontScale_" + size);
  const fontScale = savedFontScale !== null ? parseInt(savedFontScale) : defaultFontScale;
  document.documentElement.style.setProperty("--cell-font-scale", fontScale / 100);
  const elFontRange = document.getElementById("cellFontScaleRange");
  const elFontVal = document.getElementById("cellFontScaleValue");
  if (elFontRange) elFontRange.value = fontScale;
  if (elFontVal) elFontVal.textContent = fontScale + "%";
}

function applyDefaultSettingsForMode(size) {
  loadSettingsForMode(size);
}

// Set Mode
window.setMode = function (size) {
  state.gridSize = size;
  if (size === 4) {
    if (btn4x4) btn4x4.classList.add("active");
    if (btn5x5) btn5x5.classList.remove("active");
  } else {
    if (btn5x5) btn5x5.classList.add("active");
    if (btn4x4) btn4x4.classList.remove("active");
  }
  
  // Appliquer les valeurs par défaut pour le mode (4×4 ou 5×5 uniquement)
  applyDefaultSettingsForMode(size);

  // Restaurer noBacktrack à la préférence globale de l'utilisateur
  const savedNoBt = localStorage.getItem("wb_noBacktrack");
  noBacktrackEnabled = savedNoBt === "true";
  if (noBacktrackCheckbox) noBacktrackCheckbox.checked = noBacktrackEnabled;

  initGame();
};

function toggleFocusMode() {
  isFocusModeEnabled = !isFocusModeEnabled;

  if (isFocusModeEnabled) {
    document.body.classList.add("focus-mode");
    if (focusModeBtn) {
      focusModeBtn.textContent = "Focus : activé";
      focusModeBtn.classList.remove("focus-off");
      focusModeBtn.classList.add("focus-on");
    }
  } else {
    document.body.classList.remove("focus-mode");
    if (focusModeBtn) {
      focusModeBtn.textContent = "Focus : partie illimitée";
      focusModeBtn.classList.remove("focus-on");
      focusModeBtn.classList.add("focus-off");
    }
  }
}

const focusModeBtn = document.getElementById("focusModeBtn");
if (focusModeBtn) {
  focusModeBtn.addEventListener("click", toggleFocusMode);
}

// Boutons presets
const preset4x4Btn = document.getElementById("preset4x4");
const preset5x5Btn = document.getElementById("preset5x5");

if (preset4x4Btn) {
  preset4x4Btn.addEventListener("click", () => {
    applyPreset(PRESET_4X4);
  });
}

if (preset5x5Btn) {
  preset5x5Btn.addEventListener("click", () => {
    applyPreset(PRESET_5X5);
  });
}

// Modes de jeu
export function startExpertMode() {
  stopTimer();
  resetGameState();

  state.currentGameId = generateNewGameId();

  state.isExpertMode = true;
  state.isFunMode = false;
  state.isCustomGame = false;
  document.body.classList.add("expert-mode-active");

  state.challengeModeName = "Expert 3x3";
  state.gridSize = 3;

  // noBacktrack activé par défaut en mode expert 3x3
  noBacktrackEnabled = true;
  if (noBacktrackCheckbox) noBacktrackCheckbox.checked = true;
  
  // Initialiser le tracking pour l'analyse 3x3
  gameStartTime = performance.now();
  wordEvents = [];

  if (newGridBtn) newGridBtn.style.display = "none";
  if (replayBtn) replayBtn.style.display = "none";
  if (createGridBtn) createGridBtn.style.display = "none";
  if (funBtn) funBtn.style.display = "none";
  if (help2x2Btn) help2x2Btn.style.display = "none";
  if (globalStatsBtn) globalStatsBtn.style.display = "none";
  if (solveBtn) solveBtn.style.display = "block";
  if (passBtn) passBtn.style.display = "none";

  if (gridEl) {
    gridEl.classList.add("expert-grid");
    gridEl.classList.remove("fun-grid");
    gridEl.style.gridTemplateColumns = "repeat(3, 1fr)";
  }

  state.gridData = generateExpertGrid();

  state.cachedSolutions = findAllWords();
  renderGrid();
  setTimeout(resizeCanvas, 50);

  const duration = CHRONO_DURATIONS["expert3x3"] || 120;
  startTimer(duration);
  state.isChallengeActive = true;

  state.isChronoGame = true;
  state.isRankedEligible = true;
  state.currentChronoMode = "expert3x3";
  
  setRankedModeUI(true);

  updateWordList();
  if (feedbackEl) {
    feedbackEl.textContent = "Max de mots !";
    feedbackEl.className = "feedback visible valid";
  }
  updateRankedUI();
}

export function startFunMode() {
  stopTimer();
  resetGameState();

  state.currentGameId = generateNewGameId();

  state.isFunMode = true;
  state.isExpertMode = false;
  state.isCustomGame = false;

  state.challengeModeName = "Fun 2x2";
  state.gridSize = 2;
  state.shuffledFunCombos = [...FUN_COMBOS].sort(() => 0.5 - Math.random());
  state.currentFunIndex = 0;

  // Dezoom pour le mode 2x2 (cases plus grandes par défaut)
  applyGridScale(80, false);
  if (gridScaleRange) { gridScaleRange.value = 80; const elSc = document.getElementById("gridScaleValue"); if (elSc) elSc.textContent = "80%"; }
  document.documentElement.style.setProperty("--cell-font-scale", 1.0);
  const elFR = document.getElementById("cellFontScaleRange");
  const elFV = document.getElementById("cellFontScaleValue");
  if (elFR) elFR.value = 100;
  if (elFV) elFV.textContent = "100%";
  
  document.body.classList.add("fun-mode-active");

  if (newGridBtn) newGridBtn.style.display = "none";
  if (replayBtn) replayBtn.style.display = "none";
  if (createGridBtn) createGridBtn.style.display = "none";
  if (funBtn) funBtn.style.display = "none";
  if (help2x2Btn) help2x2Btn.style.display = "block";
  if (globalStatsBtn) globalStatsBtn.style.display = "none";
  if (solveBtn) solveBtn.style.display = "none";
  if (passBtn) {
    passBtn.style.display = "block";
    passBtn.textContent = "Voir solutions & passer";
  }

  if (gridEl) {
    gridEl.classList.add("fun-grid");
    gridEl.classList.remove("expert-grid");
  }

  state.isChronoGame = false;
  state.isRankedEligible = false;
  state.currentChronoMode = null;

  loadFunGrid();
  const duration = CHRONO_DURATIONS["fun2x2"] || 120;
  startTimer(duration);
  state.isChallengeActive = true;
  updateRankedUI();
}

export function loadFunGrid() {
  if (state.currentFunIndex >= state.shuffledFunCombos.length) state.currentFunIndex = 0;
  const data = loadFunGridData(state.currentFunIndex, state.shuffledFunCombos);
  if (gridEl) gridEl.style.gridTemplateColumns = "repeat(2, 1fr)";
  state.gridData = data;
  foundWords.clear();
  state.gameSolved = false;
  state.solutionMode = false;
  updateWordList();
  state.cachedSolutions = findAllWords();
  renderGrid();
  setTimeout(resizeCanvas, 50);
  if (feedbackEl) {
    feedbackEl.textContent = "Trouvez tout !";
    feedbackEl.className = "feedback visible";
  }
}

// Drag & Drop
function startDrag(e, cell) {
  if (state.gameSolved || state.isEditing) return;
  state.isDragging = true;
  state.selectionPath = [{ r: parseInt(cell.dataset.r), c: parseInt(cell.dataset.c) }];
  playSelection(0);
  vibrateSelect();
  updateVisuals();
}

function onDragEnter(e, cell) {
  if (!state.isDragging) return;
  // Obtenir les coordonnées du pointeur
  const x = e.clientX || (e.touches && e.touches[0]?.clientX) || 0;
  const y = e.clientY || (e.touches && e.touches[0]?.clientY) || 0;
  addToPath(parseInt(cell.dataset.r), parseInt(cell.dataset.c), x, y, cell);
}

function endDrag() {
  if (!state.isDragging) return;
  state.isDragging = false;
  validateWord();
  state.selectionPath = [];
  updateVisuals();
  clearCanvas();
}

function addToPath(r, c, pointerX, pointerY, cellElement) {
  // Retour en arrière (sauf si bloqué par l'option)
  if (state.selectionPath.length > 1 && !noBacktrackEnabled) {
    const prev = state.selectionPath[state.selectionPath.length - 2];
    if (prev.r === r && prev.c === c) {
      state.selectionPath.pop();
      updateVisuals();
      return;
    }
  }
  const last = state.selectionPath[state.selectionPath.length - 1];
  const isAdj = Math.abs(last.r - r) <= 1 && Math.abs(last.c - c) <= 1;
  const isVisited = state.selectionPath.some((p) => p.r === r && p.c === c);
  
  if (!isAdj || isVisited) return;
  
  const dr = r - last.r;
  const dc = c - last.c;
  
  // Logique de tolérance diagonale avec zones mortes (uniquement pour 4×4 et 5×5)
  if (diagonalToleranceValue > 0 && (state.gridSize === 4 || state.gridSize === 5) && cellElement && pointerX !== undefined && pointerY !== undefined) {
    const isDiagonal = Math.abs(dr) === 1 && Math.abs(dc) === 1;
    const isHorizontal = dr === 0 && Math.abs(dc) === 1;
    const isVertical = Math.abs(dr) === 1 && dc === 0;
    
    // Pour les mouvements diagonaux, toujours accepter (pas de zone morte)
    if (!isDiagonal && (isHorizontal || isVertical)) {
      // Obtenir la position relative du doigt dans la case
      const cellRect = cellElement.getBoundingClientRect();
      const relativeX = pointerX - cellRect.left; // Position relative en X (0 = gauche, width = droite)
      const relativeY = pointerY - cellRect.top;  // Position relative en Y (0 = haut, height = bas)
      
      const cellWidth = cellRect.width;
      const cellHeight = cellRect.height;
      
      // Calculer la largeur de la zone morte (tolérance progressive)
      // 0% = aucune zone morte, 100% = zone morte importante (jusqu'à 40% de chaque côté)
      const toleranceFactor = diagonalToleranceValue / 100;
      const deadZoneSize = cellWidth * 0.4 * toleranceFactor; // Max 40% de chaque côté à 100%
      
      // Définir les zones centrales acceptables
      const centerXStart = deadZoneSize;
      const centerXEnd = cellWidth - deadZoneSize;
      const centerYStart = deadZoneSize;
      const centerYEnd = cellHeight - deadZoneSize;
      
      let rejected = false;
      
      // Pour un mouvement VERTICAL (dr=±1, dc=0) : accepter seulement si le doigt est dans la bande centrale en X
      if (isVertical) {
        if (relativeX < centerXStart || relativeX > centerXEnd) {
          // Le doigt est sur les côtés (zones mortes) - rejeter
          rejected = true;
          console.log(`[Tolérance] Sélection verticale rejetée: tolérance=${diagonalToleranceValue}%, X=${relativeX.toFixed(1)}/${cellWidth.toFixed(1)}, zone morte=${deadZoneSize.toFixed(1)}`);
        }
      }
      
      // Pour un mouvement HORIZONTAL (dr=0, dc=±1) : accepter seulement si le doigt est dans la bande centrale en Y
      if (isHorizontal) {
        if (relativeY < centerYStart || relativeY > centerYEnd) {
          // Le doigt est en haut/bas (zones mortes) - rejeter
          rejected = true;
          console.log(`[Tolérance] Sélection horizontale rejetée: tolérance=${diagonalToleranceValue}%, Y=${relativeY.toFixed(1)}/${cellHeight.toFixed(1)}, zone morte=${deadZoneSize.toFixed(1)}`);
        }
      }
      
      // Les coins deviennent automatiquement neutres :
      // Si le doigt est dans un coin (hors des bandes centrales X ET Y), rejeter horizontal/vertical
      if (!rejected && (relativeX < centerXStart || relativeX > centerXEnd) && 
                       (relativeY < centerYStart || relativeY > centerYEnd)) {
        rejected = true;
        console.log(`[Tolérance] Sélection rejetée (coin): tolérance=${diagonalToleranceValue}%, X=${relativeX.toFixed(1)}, Y=${relativeY.toFixed(1)}`);
      }
      
      if (rejected) {
        return; // Rejeter la sélection
      }
    }
  }
  
  // Ajouter au chemin
  state.selectionPath.push({ r, c });
  playSelection(state.selectionPath.length - 1);
  vibrateSelect();
  updateVisuals();
}

function updateVisuals() {
  if (!gridEl) return;
  Array.from(gridEl.children).forEach((el) => el.classList.remove("selected"));
  let word = "";
  let prevLetter = "";
  state.selectionPath.forEach((pos) => {
    const idx = pos.r * state.gridSize + pos.c;
    const cell = gridEl.children[idx];
    if (cell) {
      cell.classList.add("selected");
      const letter = state.gridData[pos.r][pos.c];
      // Règle QU+U : si la lettre précédente était QU et la lettre actuelle est U, on ignore le U
      if (prevLetter === "QU" && letter === "U") {
        // Skip ce U
      } else {
        word += letter;
      }
      prevLetter = letter;
    }
  });
  if (wordDisplay) wordDisplay.textContent = word;
  drawPath();
}

// Validation
function validateWord() {
  const word = wordDisplay ? wordDisplay.textContent : "";
  if (word.length < 4) {
    if (word.length >= 1) showFeedback("Trop court", "invalid");
    return;
  }

  const isValid = state.dictionaryLoaded ? DICTIONARY.has(word) : word.length >= 4;

  if (isValid) {
    if (!foundWords.has(word)) {
      foundWords.add(word);
      const pts = getWordPoints(word);
      state.currentScore += pts;
      
      // Tracking pour analyse ranked (3x3, 4x4, 5x5)
      if (gameStartTime !== null && 
          ((state.isExpertMode && state.gridSize === 3) || 
           (state.isRankedEligible && (state.gridSize === 4 || state.gridSize === 5)))) {
        const elapsedSec = (performance.now() - gameStartTime) / 1000;
        wordEvents.push({ t: elapsedSec, points: pts });
      }
      
      showFeedback(word + " +" + pts, "valid");
      playSuccess();
      vibrateSuccess();
      updateWordList();
      updateScoreDisplay(state.currentScore);
      logWordFind(word, getCurrentMode());

      if (state.isFunMode && state.cachedSolutions && foundWords.size === state.cachedSolutions.size) {
        showFeedback("GRILLE TERMINÉE !", "valid");
        setTimeout(() => {
          state.currentFunIndex++;
          if (passBtn) passBtn.textContent = "Voir solutions & passer";
          loadFunGrid();
        }, 800);
      }
    } else {
      showFeedback("Déjà trouvé", "invalid");
      vibrateError();
    }
  } else {
    showFeedback("Inconnu", "invalid");
    vibrateError();
  }
}

// Liste des mots
export function updateWordList() {
  if (!listEl) return;
  listEl.innerHTML = "";
  let sourceWords = [];
  let maxPossibleScore = 0;
  const filterText = filterInput ? filterInput.value.toUpperCase() : "";

  if ((state.solutionMode || state.isExpertMode) && state.cachedSolutions) {
    sourceWords = Array.from(state.cachedSolutions);
    if (listTitleEl) listTitleEl.textContent = state.solutionMode ? "Résultats" : "Objectif";
    sourceWords.forEach((w) => (maxPossibleScore += getWordPoints(w)));
    if (scoreCompEl) {
      scoreCompEl.textContent = "Mots : " + foundWords.size + " / " + state.cachedSolutions.size + "\nPoints : " + state.currentScore + " / " + maxPossibleScore;
    }
    if (!state.solutionMode) sourceWords = Array.from(foundWords);
  } else if (state.isFunMode && state.cachedSolutions) {
    if (scoreCompEl) scoreCompEl.textContent = "Trouvés : " + foundWords.size + " / " + state.cachedSolutions.size;
    sourceWords = Array.from(foundWords);
  } else {
    sourceWords = Array.from(foundWords);
    if (listTitleEl) listTitleEl.textContent = "Score Actuel";
  }

  let filteredWords = sourceWords;
  if (filterText) filteredWords = sourceWords.filter((w) => w.includes(filterText));
  if (state.solutionMode) {
    filteredWords.sort((a, b) => b.length - a.length || a.localeCompare(b));
  } else {
    // Pendant la partie : afficher les derniers mots trouvés en premier
    filteredWords.reverse();
  }

  filteredWords.forEach((w) => {
    const pts = getWordPoints(w);
    const li = document.createElement("li");

    // Conteneur pour mot + points (groupés à gauche)
    const wordGroup = document.createElement("span");
    wordGroup.className = "word-group";
    wordGroup.style.cssText = "display:flex; align-items:center; gap:8px;";

    const spanWord = document.createElement("span");
    spanWord.textContent = w;
    const spanPts = document.createElement("span");
    spanPts.className = "word-points";
    spanPts.textContent = pts;

    if (state.solutionMode) {
      if (foundWords.has(w)) {
        spanWord.style.fontWeight = "bold";
        spanWord.style.color = "#4cd137";
      } else {
        li.classList.add("missed");
      }
    }

    wordGroup.appendChild(spanWord);
    wordGroup.appendChild(spanPts);
    li.appendChild(wordGroup);

    if (state.solutionMode) {
      // Ajouter étoile favori en mode solution (poussée à droite)
      const starBtn = document.createElement("span");
      starBtn.className = "fav-star";
      starBtn.dataset.word = w;
      starBtn.textContent = isFavorite(w) ? "★" : "☆";
      starBtn.style.cssText = `cursor:pointer; margin-left:auto; font-size:1.2em; color:${isFavorite(w) ? "#f1c40f" : "#ccc"};`;
      starBtn.title = isFavorite(w) ? "Retirer des favoris" : "Ajouter aux favoris";
      starBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const word = e.target.dataset.word;
        if (isFavorite(word)) {
          if (await removeFavorite(word)) {
            e.target.textContent = "☆";
            e.target.style.color = "#ccc";
            e.target.title = "Ajouter aux favoris";
          }
        } else {
          if (await addFavorite(word)) {
            e.target.textContent = "★";
            e.target.style.color = "#f1c40f";
            e.target.title = "Retirer des favoris";
          }
        }
      });
      li.appendChild(starBtn);
    }
    listEl.appendChild(li);
  });
}

if (filterInput) {
  filterInput.addEventListener("input", () => updateWordList());
}

// Solutions
export function finishAndShowSolutions() {
  if (state.isChallengeActive) {
    stopTimer();
    if (feedbackEl) {
      feedbackEl.textContent = "Partie terminée";
      feedbackEl.className = "feedback visible";
    }
  }

  if (!state.cachedSolutions || !state.cachedSolutions.size) {
    state.cachedSolutions = findAllWords();
  }
  
  console.log("Solutions calculées:", state.cachedSolutions ? state.cachedSolutions.size : 0, "mots");

  state.solutionMode = true;
  state.gameSolved = true;
  document.body.classList.add("solution-mode");

  setRankedResultsMode();

  if (backToHomeBtn) {
    backToHomeBtn.style.display = "inline-block";
  }

  const scorePanel = document.querySelector(".score-panel");
  if (scorePanel) {
    scorePanel.style.display = "flex";
  }

  // Charger les favoris avant d'afficher la liste
  fetchPlayerFavorites().then(() => {
    updateWordList();
  });

  if (listEl) {
    listEl.scrollTop = 0;
    console.log("Nombre d'éléments dans la liste:", listEl.children.length);
  }

  if (listTitleEl) listTitleEl.textContent = "Résultats";

  // Calculer l'analyse ranked si c'est une partie ranked avec tracking
  if (gameStartTime !== null && wordEvents.length > 0) {
    if (state.isExpertMode && state.gridSize === 3) {
      // Mode 3x3 : 120 secondes
      calculateRankedAnalysis(120, "3x3");
    } else if (state.isRankedEligible && (state.gridSize === 4 || state.gridSize === 5)) {
      // Mode 4x4 ou 5x5 ranked : 90 secondes
      const modeName = state.gridSize === 4 ? "4x4" : "5x5";
      calculateRankedAnalysis(90, modeName);
    }
  }

  maybeOfferExpertScore(getCurrentMode);
}

// Calculer l'analyse de la partie ranked (3x3, 4x4, 5x5)
function calculateRankedAnalysis(gameDuration, modeName) {
  const SLICE = 3;
  const nbSlices = Math.ceil(gameDuration / SLICE);
  
  const pointsBySlice = new Array(nbSlices).fill(0);
  const wordsBySlice = new Array(nbSlices).fill(0);
  
  // Répartir les événements dans les tranches
  wordEvents.forEach(event => {
    const index = Math.floor(event.t / SLICE);
    if (index < nbSlices) {
      pointsBySlice[index] += event.points;
      wordsBySlice[index] += 1;
    }
  });
  
  // Calculer les statistiques
  const totalWords = wordsBySlice.reduce((sum, val) => sum + val, 0);
  const totalPoints = pointsBySlice.reduce((sum, val) => sum + val, 0);
  const avgWordsPerMin = (totalWords / gameDuration) * 60;
  const avgPointsPerMin = (totalPoints / gameDuration) * 60;
  
  // Afficher le bouton "Voir le graphique" et stocker les données
  if (graph3x3Btn) {
    graph3x3Btn.style.display = "inline-block";
    // Stocker les données dans un attribut data pour y accéder plus tard
    graph3x3Btn.dataset.analysisData = JSON.stringify({
      pointsBySlice,
      wordsBySlice,
      totalWords,
      totalPoints,
      avgWordsPerMin,
      avgPointsPerMin,
      gameDuration,
      modeName
    });
  }
}

// Création manuelle
export function startManualCreation() {
  resetGameState();
  stopTimer();
  if (newGridBtn) newGridBtn.style.display = "none";
  if (replayBtn) replayBtn.style.display = "none";
  if (createGridBtn) createGridBtn.style.display = "none";
  if (funBtn) funBtn.style.display = "none";
  if (help2x2Btn) help2x2Btn.style.display = "none";
  if (globalStatsBtn) globalStatsBtn.style.display = "none";
  if (solveBtn) solveBtn.style.display = "none";
  if (validateCustomBtn) validateCustomBtn.style.display = "block";
  state.isEditing = true;
  if (feedbackEl) {
    feedbackEl.textContent = "Remplissez les cases";
    feedbackEl.className = "feedback visible";
  }
  if (!gridEl) return;
  gridEl.innerHTML = "";
  for (let r = 0; r < state.gridSize; r++)
    for (let c = 0; c < state.gridSize; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const input = document.createElement("input");
      input.className = "cell-input";
      input.maxLength = 2;
      input.dataset.r = r;
      input.dataset.c = c;
      input.dataset.index = r * state.gridSize + c;
      input.addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase(); });
      cell.appendChild(input);
      gridEl.appendChild(cell);
    }
}

export function validateGrid() {
  const inputs = document.querySelectorAll(".cell-input");
  state.gridData = Array.from({ length: state.gridSize }, () => Array(state.gridSize).fill(""));
  for (let i = 0; i < inputs.length; i++) {
    let val = inputs[i].value.trim().toUpperCase();
    if (!val) { alert("Remplissez tout !"); return; }
    state.gridData[parseInt(inputs[i].dataset.r)][parseInt(inputs[i].dataset.c)] = val;
  }
  state.currentGameId = generateNewGameId();
  state.isEditing = false;
  state.isCustomGame = true;
  if (newGridBtn) newGridBtn.style.display = "block";
  if (replayBtn) replayBtn.style.display = "block";
  if (createGridBtn) createGridBtn.style.display = "block";
  if (funBtn) funBtn.style.display = "block";
  if (help2x2Btn) help2x2Btn.style.display = "block";
  if (globalStatsBtn) globalStatsBtn.style.display = "block";
  if (solveBtn) solveBtn.style.display = "block";
  if (validateCustomBtn) validateCustomBtn.style.display = "none";
  if (feedbackEl) feedbackEl.className = "feedback";
  renderGrid();
  setTimeout(resizeCanvas, 50);
}

// Aide 2x2
function generateHelpContent() {
  if (!state.dictionaryLoaded) return;
  if (!helpGridList) return;
  if (helpGridList.children.length > 1) return;
  helpGridList.innerHTML = "";
  FUN_COMBOS.forEach((combo) => {
    const words = solveGridForDisplay(combo);
    const div = document.createElement("div");
    div.className = "help-item";
    let gridHTML = '<div class="mini-grid">';
    for (let char of combo) gridHTML += `<div class="mini-cell">${char}</div>`;
    gridHTML += "</div>";
    let wordsHTML = '<div class="help-words">';
    if (words.length > 0) words.forEach((w) => (wordsHTML += `<span class="word-tag">${w}</span>`));
    else wordsHTML += "Pas de mot trouvé.";
    wordsHTML += "</div>";
    div.innerHTML = `<div class="help-item-header">${gridHTML}<div style="font-weight:bold; color:#4a90e2;">${words.length} Mots</div></div>${wordsHTML}`;
    helpGridList.appendChild(div);
  });
}

function solveGridForDisplay(lettersStr) {
  const letters = lettersStr.split("");
  const grid2x2 = [[letters[0], letters[1]], [letters[2], letters[3]]];
  const results = new Set();
  const visited = [[false, false], [false, false]];
  const dirs = [[-1, -1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  function dfs(r, c, currentStr, localVisited) {
    currentStr += grid2x2[r][c];
    if (!PREFIXES.has(currentStr)) return;
    if (currentStr.length >= 4 && DICTIONARY.has(currentStr)) results.add(currentStr);
    localVisited[r][c] = true;
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 2 && nc >= 0 && nc < 2 && !localVisited[nr][nc]) dfs(nr, nc, currentStr, localVisited);
    }
    localVisited[r][c] = false;
  }
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) dfs(r, c, "", visited);
  return Array.from(results).sort((a, b) => b.length - a.length || a.localeCompare(b));
}

// Configuration drag handlers
setDragHandlers({
  startDrag,
  onDragEnter,
  endDrag,
  addToPath,
  isDragging: () => state.isDragging
});
setupDragListeners();

// Configuration chrono callback
setEndChallengeCallback(() => {
  // Si c'est le mode Fun 2x2, afficher la pop-up de fin
  if (state.isFunMode) {
    showFunModeEndModal();
  } else {
    maybeOfferExpertScore(getCurrentMode);
  }
});

// Fonction pour afficher la pop-up de fin du mode Sprint 2x2
function showFunModeEndModal() {
  const score = state.currentScore;
  const modal = document.getElementById("onlineScoreModal");
  const msgEl = document.getElementById("modalScoreMsg");

  if (!modal || !msgEl) return;

  // Bloquer le scroll en arrière-plan
  document.body.style.overflow = "hidden";

  // Message principal : juste le score
  msgEl.textContent = `Bravo ! Vous avez obtenu ${score} points.`;

  // Texte en dessous du score (plus de "Envoyer au classement mondial ?")
  const subEl = modal.querySelector(".modal-sub");
  if (subEl) {
    subEl.textContent = ""; // ou par ex. "Mode 2x2 terminé !"
  }

  // Cacher le champ "Ton Pseudo"
  if (onlinePseudoInput) {
    onlinePseudoInput.style.display = "none";
  }

  // Afficher la zone des boutons du modal
  const actionsEl = modal.querySelector(".modal-actions");
  if (actionsEl) {
    actionsEl.style.display = "flex"; // ou "" si tu préfères laisser le CSS décider
  }

  // Utiliser le bouton "Ignorer" comme bouton "Fermer"
  if (btnIgnoreScore) {
    btnIgnoreScore.style.display = "inline-block";
    btnIgnoreScore.textContent = "Fermer";

    btnIgnoreScore.onclick = () => {
      // Fermer le popup
      modal.style.display = "none";
      // Rétablir le scroll
      document.body.style.overflow = "auto";
      // Réactiver la grille
      if (gridEl) {
        gridEl.style.pointerEvents = "auto";
        gridEl.style.opacity = "1";
      }
    };
  }

  // Cacher complètement le bouton "Envoyer"
  if (btnSendScore) {
    btnSendScore.style.display = "none";
    btnSendScore.onclick = null;
  }

  // Afficher le modal
  modal.style.display = "flex";

  // (optionnel) tu peux garder ce bloc si tu veux désactiver les gros boutons derrière
  if (newGridBtn) newGridBtn.style.display = "none";
  if (createGridBtn) createGridBtn.style.display = "none";
  if (funBtn) funBtn.style.display = "none";
  if (globalStatsBtn) globalStatsBtn.style.display = "none";
  if (solveBtn) solveBtn.style.display = "none";
  if (passBtn) passBtn.style.display = "none";

  // Garder le bouton Aide visible
  if (help2x2Btn) help2x2Btn.style.display = "block";

  // Désactiver l'interaction avec la grille
  if (gridEl) {
    gridEl.style.pointerEvents = "none";
    gridEl.style.opacity = "0.6";
  }
}



// Listeners
if (topExpertBtn) topExpertBtn.addEventListener("click", startExpertMode);
if (newGridBtn) newGridBtn.addEventListener("click", () => { initGame(); });
if (replayBtn) {
  replayBtn.addEventListener("click", () => {
    // Si on était en mode Fun, réinitialiser complètement
    if (state.isFunMode) {
      const modal = document.getElementById("onlineScoreModal");
      if (modal) modal.style.display = "none";
      if (gridEl) {
        gridEl.style.pointerEvents = "auto";
        gridEl.style.opacity = "1";
      }
      document.body.style.overflow = "auto";
      state.isFunMode = false;
      setHomeMode();
      initGame();
      return;
    }
    replayGrid();
  });
}
if (createGridBtn) createGridBtn.addEventListener("click", startManualCreation);
if (funBtn) funBtn.addEventListener("click", startFunMode);
if (validateCustomBtn) validateCustomBtn.addEventListener("click", validateGrid);

if (passBtn) {
  passBtn.addEventListener("click", () => {
    if (passBtn.textContent.includes("Voir")) {
      if (!state.cachedSolutions) state.cachedSolutions = findAllWords();
      state.solutionMode = true;
      state.gameSolved = true;
      fetchPlayerFavorites().then(() => updateWordList());
      passBtn.textContent = "Grille suivante ⏭️";
    } else {
      state.currentFunIndex++;
      passBtn.textContent = "Voir solutions & passer";
      loadFunGrid();
    }
  });
}

if (solveBtn) {
  solveBtn.addEventListener("click", () => {
    if (state.solutionMode) return;

    if (!state.dictionaryLoaded) {
      showFeedback("Dico pas encore chargé", "invalid");
      return;
    }

    if (state.isCustomGame && !state.gameSolved && state.gridSize !== 3) {
      if (solveBtn.disabled) return;
      let countdown = 10;
      solveBtn.disabled = true;
      solveBtn.textContent = `Attente ${countdown}s...`;
      let interval = setInterval(() => {
        countdown--;
        solveBtn.textContent = `Attente ${countdown}s...`;
        if (countdown <= 0) {
          clearInterval(interval);
          solveBtn.disabled = false;
          solveBtn.textContent = "Voir solutions";
          finishAndShowSolutions();
        }
      }, 1000);
      return;
    }

    finishAndShowSolutions();
  });
}

if (btnIgnoreScore) {
  btnIgnoreScore.addEventListener("click", () => { onlineScoreModal.style.display = "none"; });
}
if (btnSendScore) {
  btnSendScore.addEventListener("click", () => { sendExpertScore(getCurrentMode); });
}

if (globalStatsBtn) {
  globalStatsBtn.addEventListener("click", () => {
    if (statsModal) {
      statsModal.style.display = "flex";
      setStatsTab("player"); // Toujours afficher "Mes stats" par défaut
    }
  });
}
if (closeStatsBtn) {
  closeStatsBtn.addEventListener("click", () => { statsModal.style.display = "none"; });
}
if (statsTabGlobal && statsTabPlayer) {
  statsTabGlobal.addEventListener("click", () => setStatsTab("global"));
  statsTabPlayer.addEventListener("click", () => setStatsTab("player"));
}
if (statsTabFavorites) {
  statsTabFavorites.addEventListener("click", () => setStatsTab("favorites"));
}
if (statsModeFilters) {
  statsModeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-filter");
    if (!btn) return;
    const m = btn.dataset.mode || "all";
    loadPlayerStats(m);
  });
}

if (rankedToggleBtn) {
  rankedToggleBtn.addEventListener("click", () => {
    state.isTimedModeEnabled = !state.isTimedModeEnabled;
    updateRankedUI();
    if (state.gridSize === 4 || state.gridSize === 5) initGame();
  });
}

// Sliders
function applyGridScale(value, save = true) {
  const scale = value / 100;
  document.documentElement.style.setProperty("--grid-scale", scale);
  if (save && (state.gridSize === 4 || state.gridSize === 5)) {
    localStorage.setItem("wb_gridScale_" + state.gridSize, value);
  }

  const wordArea = document.querySelector(".word-display-area");
  if (wordArea) {
    const extra = Math.max(0, (scale - 1) * 60);
    wordArea.style.marginBottom = 12 + extra + "px";
  }

  resizeCanvas();
}

if (gridScaleRange) {
  gridScaleRange.addEventListener("input", (e) => {
    applyGridScale(e.target.value, true);
  });
}

function applyGridGap(value, save = true) {
  const px = value + "px";
  document.documentElement.style.setProperty("--grid-gap", px);
  if (save && (state.gridSize === 4 || state.gridSize === 5)) {
    localStorage.setItem("wb_gridGap_" + state.gridSize, value);
  }
  resizeCanvas();
}

if (gridGapRange) {
  gridGapRange.addEventListener("input", (e) => {
    applyGridGap(e.target.value, true);
  });
}

// Position verticale de la grille
function applyGridVerticalOffset(value, save = true) {
  const px = value + "px";
  document.documentElement.style.setProperty("--grid-vertical-offset", px);

  if (gridVerticalOffsetValue) {
    gridVerticalOffsetValue.textContent = px;
  }

  if (save && (state.gridSize === 4 || state.gridSize === 5)) {
    localStorage.setItem("wb_gridVerticalOffset_" + state.gridSize, value);
  }
}

if (gridVerticalOffset) {
  gridVerticalOffset.addEventListener("input", (e) => {
    applyGridVerticalOffset(e.target.value, true);
  });
}

// Tolérance diagonale
function applyDiagonalTolerance(value, save = true) {
  diagonalToleranceValue = parseInt(value);
  if (save && (state.gridSize === 4 || state.gridSize === 5)) {
    localStorage.setItem("wb_diagonalTolerance_" + state.gridSize, value);
  }
}

if (diagonalToleranceRange) {
  diagonalToleranceRange.addEventListener("input", (e) => {
    applyDiagonalTolerance(parseInt(e.target.value), true);
  });
}

// Option bloquer le retour en arrière
function loadNoBacktrackSetting() {
  const saved = localStorage.getItem("wb_noBacktrack");
  noBacktrackEnabled = saved === "true";
  if (noBacktrackCheckbox) {
    noBacktrackCheckbox.checked = noBacktrackEnabled;
  }
}

if (noBacktrackCheckbox) {
  noBacktrackCheckbox.addEventListener("change", () => {
    noBacktrackEnabled = noBacktrackCheckbox.checked;
    localStorage.setItem("wb_noBacktrack", noBacktrackEnabled ? "true" : "false");
  });
}

// Retour à l'accueil
if (backToHomeBtn) {
  backToHomeBtn.addEventListener("click", () => {
    if (state.isChallengeActive) {
      stopTimer();
    }
    
    state.isChronoGame = false;
    state.isRankedEligible = false;
    state.currentChronoMode = null;
    state.isChallengeActive = false;
    state.isTimedModeEnabled = false;
    
    const mainContainer = document.querySelector(".main-container");
    const gameArea = document.querySelector(".game-area");
    const scorePanel = document.querySelector(".score-panel");
    const gridWrapper = document.querySelector(".grid-wrapper");
    const rankedStack = document.querySelector(".ranked-stack");
    
    if (mainContainer && scorePanel && rankedStack && rankedStack.contains(scorePanel)) {
      mainContainer.appendChild(scorePanel);
    }
    
    if (gameArea && gridWrapper && rankedStack && rankedStack.contains(gridWrapper)) {
      gameArea.insertBefore(gridWrapper, gameArea.querySelector(".action-buttons"));
    }
    
    if (gridWrapper) {
      gridWrapper.style.transform = "";
      gridWrapper.style.marginBottom = "";
      gridWrapper.style.marginTop = "";
    }
    
    setHomeMode();
    updateRankedUI();
    
    resetGameState();
    
    initGame();
  });
}

// Aide
if (help2x2Btn) {
  help2x2Btn.addEventListener("click", () => {
    if (!helpModal) return;
    helpModal.style.display = "flex";
    generateHelpContent();
  });
}
if (closeHelpBtn) {
  closeHelpBtn.addEventListener("click", () => { if (helpModal) helpModal.style.display = "none"; });
}

window.resetToDefaults = resetToDefaults;
export { resetToDefaults };

// Initialisation
window.addEventListener("load", async () => {
  setHomeMode();
  loadSettingsForMode(state.gridSize); // Charger les paramètres du mode par défaut
  loadNoBacktrackSetting(); // Charger l'option retour en arrière
  initSounds(); // Précharger les sons en mémoire
  loadDictionary(); // initGame() est appelé dans loadDictionary()
  loadExpertLeaderboard();
  loadGlobalRanking();
  updateRankedUI();

  // Envoyer les scores en attente (si connexion instable précédemment)
  sendPendingScores();

  // Forcer un recalcul du layout pour stabiliser le rendu de la grille
  requestAnimationFrame(() => {
    const gridWrapper = document.querySelector(".grid-wrapper");
    if (gridWrapper) {
      gridWrapper.style.opacity = "0.99";
      requestAnimationFrame(() => {
        gridWrapper.style.opacity = "";
      });
    }
  });
});


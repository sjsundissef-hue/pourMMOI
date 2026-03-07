// ==========================================
// === GESTION DE L'INTERFACE UTILISATEUR ===
// ==========================================

import { 
  BODY_HOME_CLASS, 
  BODY_RANKED_CLASS, 
  BODY_RANKED_RESULTS_CLASS 
} from './config.js';

import { 
  solveBtn, 
  backToHomeBtn, 
  feedbackEl, 
  scoreDisplayEl,
  rankedToggleBtn,
  rankedModeBadge,
  settingsBtn,
  gridScaleRange,
  gridGapRange,
  diagonalToleranceRange,
  gridVerticalOffset,
  gridVerticalOffsetValue,
  colorBg,
  colorCaseBg,
  colorCaseShadow,
  colorGridBg,
  colorCaseSelected,
  colorCaseBorderSelected,
  colorText,
  colorAccent,
  useGradient,
  gradientControls,
  gradientColor1,
  gradientColor2,
  gradientAngle,
  cellShapeSelect,
  cellFontScaleRange,
  cellCircleSizeRange,
  showConnectionLinesCheckbox,
  soundToggle,
  resetSettingsBtn,
  exportThemeBtn,
  exportThemeArea,
  exportThemeTextarea,
  graph3x3Btn,
  analysisModal,
  closeAnalysisBtn,
  analysisChart,
  analysisTotalWords,
  analysisTotalPoints,
  analysisAvgSpeed,
  analysisNoAccount,
  analysisChartContainer,
  closeNoAccountBtn,
  analysisModalTitle
} from './dom.js';

import { state } from './state.js';
import { setShowConnectionLines } from './grid.js';
import { setSoundEnabled, getSoundEnabled } from './sounds.js';

// Feedback
export function showFeedback(text, type) {
  if (!feedbackEl) return;
  feedbackEl.textContent = text;
  feedbackEl.className = "feedback visible " + type;
  setTimeout(() => {
    if (feedbackEl.textContent === text) feedbackEl.className = "feedback";
  }, 3000);
}

// Score (currentScore passé en paramètre)
export function updateScoreDisplay(currentScore) {
  if (!scoreDisplayEl) return;
  scoreDisplayEl.textContent = currentScore + " pts";
}

// UI Ranked
export function updateRankedUI() {
  const isTimedEnabled = state.isTimedModeEnabled;
  if (rankedToggleBtn) {
    rankedToggleBtn.classList.toggle("ranked-active", isTimedEnabled);
    rankedToggleBtn.classList.toggle("ranked-off", !isTimedEnabled);
    rankedToggleBtn.innerHTML = isTimedEnabled
      ? '🏆 Mode ranked : ON'
      : '🏆 Mode ranked : OFF<br><span style="font-size:0.7em; opacity:0.8;">partie 1min30</span>';
  }
  if (rankedModeBadge) {
    const isChrono = state.isChronoGame;
    const isExpert = state.isExpertMode;
    const size = state.gridSize;
    const shouldShow = isChrono && (isExpert || (!isExpert && (size === 4 || size === 5)));
    rankedModeBadge.style.display = shouldShow ? "inline-block" : "none";
    if (shouldShow) rankedModeBadge.textContent = "Partie ranked";
  }
}

// États UI
export function setHomeMode() {
  const body = document.body;
  body.classList.remove(BODY_RANKED_CLASS);
  body.classList.remove(BODY_RANKED_RESULTS_CLASS);
  body.classList.add(BODY_HOME_CLASS);
  
  if (solveBtn) {
    solveBtn.textContent = "Voir solutions";
  }
  
  if (backToHomeBtn) {
    backToHomeBtn.style.display = "none";
  }
  
  // Remettre le score-panel à sa place normale si nécessaire
  const mainContainer = document.querySelector(".main-container");
  const scorePanel = document.querySelector(".score-panel");
  const rankedStack = document.querySelector(".ranked-stack");
  if (mainContainer && scorePanel && rankedStack && rankedStack.contains(scorePanel)) {
    mainContainer.appendChild(scorePanel);
  }
}

export function setRankedModeUI(active) {
  const body = document.body;
  if (active) {
    body.classList.add(BODY_RANKED_CLASS);
    body.classList.remove(BODY_RANKED_RESULTS_CLASS);
    body.classList.remove(BODY_HOME_CLASS);
    if (solveBtn) {
      solveBtn.textContent = "Voir Résultats";
    }
  } else {
    setHomeMode();
  }
}

export function setRankedResultsMode() {
  const body = document.body;
  body.classList.remove(BODY_RANKED_CLASS);
  body.classList.add(BODY_RANKED_RESULTS_CLASS);
  body.classList.remove(BODY_HOME_CLASS);
  
  if (backToHomeBtn) {
    backToHomeBtn.style.display = "inline-block";
  }
  
  // Déplacer la grille et le score-panel dans ranked-stack
  const rankedStack = document.querySelector(".ranked-stack");
  const gridWrapper = document.querySelector(".grid-wrapper");
  const scorePanel = document.querySelector(".main-container > .score-panel") || 
                     document.querySelector(".ranked-stack .score-panel") ||
                     document.querySelector(".score-panel");
  
  if (rankedStack) {
    if (gridWrapper && !rankedStack.contains(gridWrapper)) {
      rankedStack.insertBefore(gridWrapper, rankedStack.firstChild);
    }
    if (scorePanel && !rankedStack.contains(scorePanel)) {
      rankedStack.appendChild(scorePanel);
    }
  }
}

// ==========================================
// === GESTION DES PARAMÈTRES DE THÈME ===
// ==========================================

// Valeurs par défaut
const DEFAULT_THEME = {
  bgColor: "#f4f4eb",
  caseBg: "#ffffff",
  caseShadow: "#c8c8be",
  gridBackground: "#dcdcd0",
  caseSelected: "#FFF176",
  caseBorderSelected: "#FFF176",
  textColor: "#000000",
  accentColor: "#4a90e2",
  useGradient: true,
  gradientColor1: "#F5A064",
  gradientColor2: "#EE6E73",
  gradientAngle: "180deg",
  cellShape: "round",
  cellFontScale: 130,
  cellCircleSize: 90,
  showConnectionLines: true
};

// Appliquer une couleur CSS
function applyCSSVariable(varName, value) {
  document.documentElement.style.setProperty(varName, value);
}

// Appliquer le fond (uni ou dégradé)
function applyBackground() {
  const useGrad = useGradient && useGradient.checked;
  
  if (useGrad) {
    const color1 = gradientColor1 ? gradientColor1.value : DEFAULT_THEME.gradientColor1;
    const color2 = gradientColor2 ? gradientColor2.value : DEFAULT_THEME.gradientColor2;
    const angle = gradientAngle ? gradientAngle.value : DEFAULT_THEME.gradientAngle;
    document.body.style.backgroundImage = `linear-gradient(${angle}, ${color1}, ${color2})`;
    document.body.style.backgroundColor = "";
  } else {
    const bgColor = colorBg ? colorBg.value : DEFAULT_THEME.bgColor;
    document.body.style.backgroundColor = bgColor;
    document.body.style.backgroundImage = "none";
  }
}

// Appliquer la forme des cases
function applyCellShape(shape) {
  document.body.classList.toggle("cell-round", shape === "round");
}

// Mettre à jour toutes les couleurs
function updateAllColors() {
  if (colorBg) applyCSSVariable("--bg-color", colorBg.value);
  if (colorCaseBg) applyCSSVariable("--case-bg", colorCaseBg.value);
  if (colorCaseShadow) applyCSSVariable("--case-shadow", colorCaseShadow.value);
  if (colorGridBg) applyCSSVariable("--grid-background", colorGridBg.value);
  if (colorCaseSelected) applyCSSVariable("--case-selected", colorCaseSelected.value);
  if (colorCaseBorderSelected) applyCSSVariable("--case-border-selected", colorCaseBorderSelected.value);
  if (colorText) applyCSSVariable("--text-color", colorText.value);
  if (colorAccent) applyCSSVariable("--accent-color", colorAccent.value);
  
  applyBackground();
  
  // Sauvegarder dans localStorage
  saveTheme();
}

// Sauvegarder le thème
function saveTheme() {
  const theme = {
    bgColor: colorBg ? colorBg.value : DEFAULT_THEME.bgColor,
    caseBg: colorCaseBg ? colorCaseBg.value : DEFAULT_THEME.caseBg,
    caseShadow: colorCaseShadow ? colorCaseShadow.value : DEFAULT_THEME.caseShadow,
    gridBackground: colorGridBg ? colorGridBg.value : DEFAULT_THEME.gridBackground,
    caseSelected: colorCaseSelected ? colorCaseSelected.value : DEFAULT_THEME.caseSelected,
    caseBorderSelected: colorCaseBorderSelected ? colorCaseBorderSelected.value : DEFAULT_THEME.caseBorderSelected,
    textColor: colorText ? colorText.value : DEFAULT_THEME.textColor,
    accentColor: colorAccent ? colorAccent.value : DEFAULT_THEME.accentColor,
    useGradient: useGradient ? useGradient.checked : false,
    gradientColor1: gradientColor1 ? gradientColor1.value : DEFAULT_THEME.gradientColor1,
    gradientColor2: gradientColor2 ? gradientColor2.value : DEFAULT_THEME.gradientColor2,
    gradientAngle: gradientAngle ? gradientAngle.value : DEFAULT_THEME.gradientAngle,
    cellShape: cellShapeSelect ? cellShapeSelect.value : DEFAULT_THEME.cellShape,
    cellFontScale: cellFontScaleRange ? parseInt(cellFontScaleRange.value) : DEFAULT_THEME.cellFontScale,
    cellCircleSize: cellCircleSizeRange ? parseInt(cellCircleSizeRange.value) : DEFAULT_THEME.cellCircleSize,
    showConnectionLines: showConnectionLinesCheckbox ? showConnectionLinesCheckbox.checked : DEFAULT_THEME.showConnectionLines
  };

  localStorage.setItem("wb_theme", JSON.stringify(theme));
}

// Charger le thème sauvegardé
const THEME_VERSION = "3";

function loadTheme() {
  // Forcer le nouveau thème si version différente (tous les utilisateurs)
  if (localStorage.getItem("wb_theme_version") !== THEME_VERSION) {
    localStorage.removeItem("wb_theme");
    localStorage.setItem("wb_theme_version", THEME_VERSION);
    applyDefaultTheme();
    return;
  }

  const saved = localStorage.getItem("wb_theme");
  if (!saved) {
    applyDefaultTheme();
    return;
  }
  
  try {
    const theme = JSON.parse(saved);
    
    // Appliquer les valeurs
    if (colorBg) colorBg.value = theme.bgColor || DEFAULT_THEME.bgColor;
    if (colorCaseBg) colorCaseBg.value = theme.caseBg || DEFAULT_THEME.caseBg;
    if (colorCaseShadow) colorCaseShadow.value = theme.caseShadow || DEFAULT_THEME.caseShadow;
    if (colorGridBg) colorGridBg.value = theme.gridBackground || DEFAULT_THEME.gridBackground;
    if (colorCaseSelected) colorCaseSelected.value = theme.caseSelected || DEFAULT_THEME.caseSelected;
    if (colorCaseBorderSelected) colorCaseBorderSelected.value = theme.caseBorderSelected || DEFAULT_THEME.caseBorderSelected;
    if (colorText) colorText.value = theme.textColor || DEFAULT_THEME.textColor;
    if (colorAccent) colorAccent.value = theme.accentColor || DEFAULT_THEME.accentColor;
    
    if (useGradient) {
      useGradient.checked = theme.useGradient || false;
      if (gradientControls) {
        gradientControls.style.display = useGradient.checked ? "block" : "none";
      }
    }
    
    if (gradientColor1) gradientColor1.value = theme.gradientColor1 || DEFAULT_THEME.gradientColor1;
    if (gradientColor2) gradientColor2.value = theme.gradientColor2 || DEFAULT_THEME.gradientColor2;
    if (gradientAngle) gradientAngle.value = theme.gradientAngle || DEFAULT_THEME.gradientAngle;
    if (cellShapeSelect) cellShapeSelect.value = theme.cellShape || DEFAULT_THEME.cellShape;
    applyCellShape(theme.cellShape || DEFAULT_THEME.cellShape);
    const fScale = theme.cellFontScale ?? DEFAULT_THEME.cellFontScale;
    if (cellFontScaleRange) { cellFontScaleRange.value = fScale; const el = document.getElementById("cellFontScaleValue"); if (el) el.textContent = fScale + "%"; }
    document.documentElement.style.setProperty("--cell-font-scale", fScale / 100);
    const cSize = theme.cellCircleSize ?? DEFAULT_THEME.cellCircleSize;
    if (cellCircleSizeRange) { cellCircleSizeRange.value = cSize; const el = document.getElementById("cellCircleSizeValue"); if (el) el.textContent = cSize + "%"; }
    document.documentElement.style.setProperty("--cell-circle-size", cSize + "%");
    const showLines = theme.showConnectionLines ?? DEFAULT_THEME.showConnectionLines;
    if (showConnectionLinesCheckbox) showConnectionLinesCheckbox.checked = showLines;
    setShowConnectionLines(showLines);

    // Appliquer les couleurs
    updateAllColors();
  } catch (e) {
    console.error("Erreur chargement thème", e);
    applyDefaultTheme();
  }
}

// Appliquer le thème par défaut
function applyDefaultTheme() {
  if (colorBg) colorBg.value = DEFAULT_THEME.bgColor;
  if (colorCaseBg) colorCaseBg.value = DEFAULT_THEME.caseBg;
  if (colorCaseShadow) colorCaseShadow.value = DEFAULT_THEME.caseShadow;
  if (colorGridBg) colorGridBg.value = DEFAULT_THEME.gridBackground;
  if (colorCaseSelected) colorCaseSelected.value = DEFAULT_THEME.caseSelected;
  if (colorCaseBorderSelected) colorCaseBorderSelected.value = DEFAULT_THEME.caseBorderSelected;
  if (colorText) colorText.value = DEFAULT_THEME.textColor;
  if (colorAccent) colorAccent.value = DEFAULT_THEME.accentColor;
  
  if (useGradient) {
    useGradient.checked = DEFAULT_THEME.useGradient;
    if (gradientControls) gradientControls.style.display = DEFAULT_THEME.useGradient ? "block" : "none";
  }
  
  if (gradientColor1) gradientColor1.value = DEFAULT_THEME.gradientColor1;
  if (gradientColor2) gradientColor2.value = DEFAULT_THEME.gradientColor2;
  if (gradientAngle) gradientAngle.value = DEFAULT_THEME.gradientAngle;
  if (cellShapeSelect) cellShapeSelect.value = DEFAULT_THEME.cellShape;
  applyCellShape(DEFAULT_THEME.cellShape);
  if (cellFontScaleRange) { cellFontScaleRange.value = DEFAULT_THEME.cellFontScale; const el = document.getElementById("cellFontScaleValue"); if (el) el.textContent = DEFAULT_THEME.cellFontScale + "%"; }
  document.documentElement.style.setProperty("--cell-font-scale", DEFAULT_THEME.cellFontScale / 100);
  if (cellCircleSizeRange) { cellCircleSizeRange.value = DEFAULT_THEME.cellCircleSize; const el = document.getElementById("cellCircleSizeValue"); if (el) el.textContent = DEFAULT_THEME.cellCircleSize + "%"; }
  document.documentElement.style.setProperty("--cell-circle-size", DEFAULT_THEME.cellCircleSize + "%");
  if (showConnectionLinesCheckbox) showConnectionLinesCheckbox.checked = DEFAULT_THEME.showConnectionLines;
  setShowConnectionLines(DEFAULT_THEME.showConnectionLines);

  updateAllColors();
}

// Exporter le thème
function exportTheme() {
  const theme = {
    bgColor: colorBg ? colorBg.value : DEFAULT_THEME.bgColor,
    caseBg: colorCaseBg ? colorCaseBg.value : DEFAULT_THEME.caseBg,
    caseShadow: colorCaseShadow ? colorCaseShadow.value : DEFAULT_THEME.caseShadow,
    caseSelected: colorCaseSelected ? colorCaseSelected.value : DEFAULT_THEME.caseSelected,
    caseBorderSelected: colorCaseBorderSelected ? colorCaseBorderSelected.value : DEFAULT_THEME.caseBorderSelected,
    textColor: colorText ? colorText.value : DEFAULT_THEME.textColor,
    accentColor: colorAccent ? colorAccent.value : DEFAULT_THEME.accentColor,
    useGradient: useGradient ? useGradient.checked : false,
    gradientColor1: gradientColor1 ? gradientColor1.value : DEFAULT_THEME.gradientColor1,
    gradientColor2: gradientColor2 ? gradientColor2.value : DEFAULT_THEME.gradientColor2,
    gradientAngle: gradientAngle ? gradientAngle.value : DEFAULT_THEME.gradientAngle
  };
  
  const json = JSON.stringify(theme, null, 2);
  if (exportThemeTextarea) {
    exportThemeTextarea.value = json;
  }
  if (exportThemeArea) {
    exportThemeArea.style.display = "block";
    exportThemeTextarea.select();
  }
}

// Ouvrir/Fermer la modal de paramètres
export function openSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) {
    modal.classList.add("active");
    document.body.classList.add("settings-modal-open");
  }
}

export function closeSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) {
    modal.classList.remove("active");
    document.body.classList.remove("settings-modal-open");
  }
  if (exportThemeArea) {
    exportThemeArea.style.display = "none";
  }
}

// Initialiser les paramètres
export function initSettings() {
  // Charger le thème sauvegardé au démarrage
  loadTheme();
  
  // Event listeners MODAL
  if (settingsBtn) {
    settingsBtn.addEventListener("click", openSettingsModal);
  }
  
  const closeModalBtn = document.getElementById("closeSettingsModal");
  if (closeModalBtn) {
    closeModalBtn.addEventListener("click", closeSettingsModal);
  }
  
  // Fermer en cliquant sur le fond
  const modal = document.getElementById("settingsModal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeSettingsModal();
      }
    });
  }
  
  // Listeners pour les color pickers
  const colorInputs = [colorBg, colorCaseBg, colorCaseShadow, colorGridBg, colorCaseSelected, 
                       colorCaseBorderSelected, colorText, colorAccent];
  colorInputs.forEach(input => {
    if (input) {
      input.addEventListener("input", updateAllColors);
    }
  });
  
  // Afficher les valeurs des sliders en temps réel
  if (gridScaleRange) {
    const gridScaleValue = document.getElementById("gridScaleValue");
    if (gridScaleValue) gridScaleValue.textContent = gridScaleRange.value + "%";
    gridScaleRange.addEventListener("input", (e) => {
      if (gridScaleValue) {
        gridScaleValue.textContent = e.target.value + "%";
      }
    });
  }
  
  if (gridGapRange) {
    const gridGapValue = document.getElementById("gridGapValue");
    if (gridGapValue) gridGapValue.textContent = gridGapRange.value + "px";
    gridGapRange.addEventListener("input", (e) => {
      if (gridGapValue) {
        gridGapValue.textContent = e.target.value + "px";
      }
    });
  }
  
  if (diagonalToleranceRange) {
    const diagonalToleranceValue = document.getElementById("diagonalToleranceValue");
    if (diagonalToleranceValue) diagonalToleranceValue.textContent = diagonalToleranceRange.value + "%";
    diagonalToleranceRange.addEventListener("input", (e) => {
      if (diagonalToleranceValue) {
        diagonalToleranceValue.textContent = e.target.value + "%";
      }
    });
  }

  if (gridVerticalOffset) {
    if (gridVerticalOffsetValue) {
      gridVerticalOffsetValue.textContent = gridVerticalOffset.value + "px";
    }
    gridVerticalOffset.addEventListener("input", (e) => {
      if (gridVerticalOffsetValue) {
        gridVerticalOffsetValue.textContent = e.target.value + "px";
      }
    });
  }
  
  // Toggle Sons et Vibrations
  if (soundToggle) {
    soundToggle.checked = getSoundEnabled();
    soundToggle.addEventListener("change", () => {
      setSoundEnabled(soundToggle.checked);
    });
  }

  // Listener lignes de connexion
  if (showConnectionLinesCheckbox) {
    showConnectionLinesCheckbox.addEventListener("change", () => {
      setShowConnectionLines(showConnectionLinesCheckbox.checked);
      saveTheme();
    });
  }

  // Listener pour la forme des cases
  if (cellShapeSelect) {
    cellShapeSelect.addEventListener("change", () => {
      applyCellShape(cellShapeSelect.value);
      saveTheme();
    });
  }

  // Slider Taille Lettre Bulle
  if (cellFontScaleRange) {
    const cellFontScaleValue = document.getElementById("cellFontScaleValue");
    if (cellFontScaleValue) cellFontScaleValue.textContent = cellFontScaleRange.value + "%";
    cellFontScaleRange.addEventListener("input", (e) => {
      if (cellFontScaleValue) cellFontScaleValue.textContent = e.target.value + "%";
      document.documentElement.style.setProperty("--cell-font-scale", e.target.value / 100);
      if (state.gridSize === 4 || state.gridSize === 5) {
        localStorage.setItem("wb_cellFontScale_" + state.gridSize, e.target.value);
      }
      saveTheme();
    });
  }

  // Slider Remplissage Bulle
  if (cellCircleSizeRange) {
    const cellCircleSizeValue = document.getElementById("cellCircleSizeValue");
    if (cellCircleSizeValue) cellCircleSizeValue.textContent = cellCircleSizeRange.value + "%";
    cellCircleSizeRange.addEventListener("input", (e) => {
      if (cellCircleSizeValue) cellCircleSizeValue.textContent = e.target.value + "%";
      document.documentElement.style.setProperty("--cell-circle-size", e.target.value + "%");
      saveTheme();
    });
  }

  // Listener pour le dégradé
  if (useGradient) {
    useGradient.addEventListener("change", () => {
      if (gradientControls) {
        gradientControls.style.display = useGradient.checked ? "block" : "none";
      }
      applyBackground();
      saveTheme();
    });
  }
  
  // Listeners pour les contrôles du dégradé
  if (gradientColor1) {
    gradientColor1.addEventListener("input", () => {
      applyBackground();
      saveTheme();
    });
  }
  
  if (gradientColor2) {
    gradientColor2.addEventListener("input", () => {
      applyBackground();
      saveTheme();
    });
  }
  
  if (gradientAngle) {
    gradientAngle.addEventListener("change", () => {
      applyBackground();
      saveTheme();
    });
  }
  
  // Bouton Réinitialiser
  if (resetSettingsBtn) {
    resetSettingsBtn.addEventListener("click", () => {
      applyDefaultTheme();
      if (typeof window.resetToDefaults === "function") {
        window.resetToDefaults();
      }
      if (exportThemeArea) {
        exportThemeArea.style.display = "none";
      }
      showFeedback("Tous les paramètres réinitialisés", "valid");
    });
  }
  
  // Bouton Exporter
  if (exportThemeBtn) {
    exportThemeBtn.addEventListener("click", exportTheme);
  }
  
  // Listener pour le bouton "Voir le graphique"
  if (graph3x3Btn) {
    graph3x3Btn.addEventListener("click", () => {
      // Vérifier si c'est une partie Focus (sans chrono) via la classe CSS
      if (document.body.classList.contains("focus-mode")) {
        showFeedback("Graphique disponible uniquement en mode ranked", "invalid");
        return;
      }
      const dataStr = graph3x3Btn.dataset.analysisData;
      if (dataStr) {
        try {
          const data = JSON.parse(dataStr);
          show3x3Analysis(data);
        } catch (e) {
          console.error("Erreur parsing données analyse", e);
        }
      } else {
        // Pas de données, vérifier si connecté
        show3x3AnalysisNoData();
      }
    });
  }
  
  // Listener pour fermer le modal d'analyse
  if (closeAnalysisBtn) {
    closeAnalysisBtn.addEventListener("click", closeAnalysisModal);
  }
  
  // Fermer en cliquant en dehors
  if (analysisModal) {
    analysisModal.addEventListener("click", (e) => {
      if (e.target === analysisModal) {
        closeAnalysisModal();
      }
    });
  }
  
  // Fermer le message "non connecté"
  if (closeNoAccountBtn) {
    closeNoAccountBtn.addEventListener("click", () => {
      if (analysisNoAccount) {
        analysisNoAccount.style.display = "none";
      }
      closeAnalysisModal();
    });
  }
}

// ==========================================
// === ANALYSE 3X3 ===
// ==========================================

let analysisChartInstance = null;

// Fonction pour afficher le message si pas de données ou non connecté
function show3x3AnalysisNoData() {
  import('./player.js').then(module => {
    const isConnected = module.isPlayerConnected ? module.isPlayerConnected() : false;
    
    if (!isConnected) {
      // Afficher un toast/popup avec message
      showFeedback("❗ Créez-vous un compte pour voir les graphiques de vos parties.", "invalid");
    } else {
      showFeedback("Aucune donnée d'analyse disponible pour cette partie.", "info");
    }
  }).catch(e => {
    console.error("Erreur import player.js", e);
    showFeedback("❗ Créez-vous un compte pour voir les graphiques de vos parties.", "invalid");
  });
}

export function show3x3Analysis(data) {
  // Vérifier si le joueur est connecté
  import('./player.js').then(module => {
    const isConnected = module.isPlayerConnected ? module.isPlayerConnected() : false;
    
    if (!isConnected) {
      // Afficher le message pour créer un compte dans le modal
      if (analysisNoAccount) {
        analysisNoAccount.style.display = "block";
      }
      if (analysisChartContainer) {
        analysisChartContainer.style.display = "none";
      }
      if (analysisModal) {
        analysisModal.classList.add("active");
        document.body.classList.add("modal-open");
      }
      return;
    }
    
    // Cacher le message et afficher le graphique
    if (analysisNoAccount) {
      analysisNoAccount.style.display = "none";
    }
    if (analysisChartContainer) {
      analysisChartContainer.style.display = "block";
    }
    
    // Mettre à jour les statistiques
    if (analysisTotalWords) {
      analysisTotalWords.textContent = data.totalWords || 0;
    }
    if (analysisTotalPoints) {
      analysisTotalPoints.textContent = data.totalPoints || 0;
    }
    if (analysisAvgSpeed) {
      const speed = (data.avgWordsPerMin || 0).toFixed(1);
      analysisAvgSpeed.textContent = `${speed} mots/min`;
    }
    
    // Mettre à jour le titre selon le mode
    const modeName = data.modeName || "3x3";
    if (analysisModalTitle) {
      analysisModalTitle.textContent = `📊 Analyse de ta partie ${modeName}`;
    }
    
    // Construire les labels pour les tranches selon la durée
    const gameDuration = data.gameDuration || 120;
    const nbSlices = Math.ceil(gameDuration / 3);
    const labels = [];
    for (let i = 0; i < nbSlices; i++) {
      const start = i * 3;
      const end = Math.min(start + 3, gameDuration);
      labels.push(`${start}-${end}s`);
    }
    
    // Détruire le graphique précédent s'il existe
    if (analysisChartInstance) {
      analysisChartInstance.destroy();
    }
    
    // Créer le nouveau graphique
    if (analysisChart && typeof Chart !== 'undefined') {
      const ctx = analysisChart.getContext('2d');
      analysisChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Points par tranche de 3s',
            data: data.pointsBySlice || [],
            backgroundColor: 'rgba(74, 144, 226, 0.6)',
            borderColor: 'rgba(74, 144, 226, 1)',
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              callbacks: {
                label: function(context) {
                  const index = context.dataIndex;
                  const points = data.pointsBySlice[index] || 0;
                  const words = data.wordsBySlice[index] || 0;
                  const localSpeed = words > 0 ? (words / 3 * 60).toFixed(1) : 0;
                  const label = labels[index] || `${index * 3}-${(index + 1) * 3}s`;
                  return [
                    `Tranche: ${label}`,
                    `Points: ${points}`,
                    `Mots: ${words}`,
                    `Vitesse locale: ${localSpeed} mots/min`
                  ];
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: 'Points'
              }
            },
            x: {
              title: {
                display: true,
                text: 'Temps (secondes)'
              },
              ticks: {
                maxRotation: 45,
                minRotation: 45,
                maxTicksLimit: 20
              }
            }
          }
        }
      });
    }
    
    // Afficher le modal
    if (analysisModal) {
      analysisModal.classList.add("active");
      document.body.classList.add("modal-open");
    }
  }).catch(e => {
    console.error("Erreur import player.js", e);
  });
}

function closeAnalysisModal() {
  if (analysisModal) {
    analysisModal.classList.remove("active");
    document.body.classList.remove("modal-open");
  }
}


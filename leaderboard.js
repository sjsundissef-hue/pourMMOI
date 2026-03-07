// ==========================================
// === CLASSEMENT ET STATISTIQUES ===
// ==========================================

import { 
  SUPABASE_URL, 
  SUPABASE_KEY, 
  LEADERBOARD_TABLE, 
  SCORES_CHRONO_TABLE 
} from './config.js';
import { state } from './state.js';
import {
  leaderboardList,
  globalRankingList,
  onlineScoreModal,
  modalScoreMsg,
  onlinePseudoInput,
  statsTabGlobal,
  statsTabPlayer,
  statsTabFavorites,
  statsMyControls,
  statsModeFilters,
  statsMySummary,
  statsWordList,
  totalWordsVal,
  uniqueWordsVal,
  bestScore3x3,
  bestScore4x4,
  bestScore5x5
} from './dom.js';
import { showFeedback } from './ui.js';
// getCurrentMode sera importé depuis state.js via une fonction exportée

// ID joueur - maintenant géré par player.js
import { getPlayerId, isPlayerConnected, getCurrentPlayer } from './player.js';

export function getPLAYER_ID() {
  return getPlayerId();
}

// Pseudo sauvegardé
export function getSavedPseudo() {
  return localStorage.getItem("wb_pseudo") || null;
}

export function savePseudo(pseudo) {
  if (pseudo && pseudo.trim()) {
    localStorage.setItem("wb_pseudo", pseudo.trim());
  }
}

// ==========================================
// === SYSTÈME DE RETRY ET FILE D'ATTENTE ===
// ==========================================

// Fetch avec retry automatique (3 tentatives, 1 seconde entre chaque)
async function fetchWithRetry(url, options, maxRetries = 3) {
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) {
        return { success: true, response };
      }
      // Réponse non-ok, on réessaie
      lastError = new Error(`HTTP ${response.status}`);
    } catch (e) {
      // Erreur réseau, on réessaie
      lastError = e;
    }

    // Attendre avant de réessayer (sauf si c'est la dernière tentative)
    if (attempt < maxRetries) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  return { success: false, error: lastError };
}

// Sauvegarder un score en attente dans localStorage
function savePendingScore(scoreData) {
  try {
    const pending = JSON.parse(localStorage.getItem("wb_pending_scores") || "[]");
    // Éviter les doublons (même game_id)
    const exists = pending.some(s => s.game_id === scoreData.game_id);
    if (!exists) {
      pending.push(scoreData);
      localStorage.setItem("wb_pending_scores", JSON.stringify(pending));
    }
  } catch (e) {
    console.error("Erreur sauvegarde score en attente", e);
  }
}

// Récupérer les scores en attente
function getPendingScores() {
  try {
    return JSON.parse(localStorage.getItem("wb_pending_scores") || "[]");
  } catch (e) {
    return [];
  }
}

// Supprimer un score de la file d'attente
function removePendingScore(gameId) {
  try {
    const pending = getPendingScores().filter(s => s.game_id !== gameId);
    localStorage.setItem("wb_pending_scores", JSON.stringify(pending));
  } catch (e) {
    console.error("Erreur suppression score en attente", e);
  }
}

// Envoyer tous les scores en attente (appelé au chargement)
export async function sendPendingScores() {
  const pending = getPendingScores();
  if (pending.length === 0) return;

  console.log(`📤 ${pending.length} score(s) en attente à envoyer...`);

  for (const scoreData of pending) {
    try {
      // Envoyer à scores_chrono
      const result = await fetchWithRetry(
        `${SUPABASE_URL}/rest/v1/${SCORES_CHRONO_TABLE}`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify({
            player_id: scoreData.player_id,
            pseudo: scoreData.pseudo,
            mode: scoreData.mode,
            board_size: scoreData.board_size,
            score: scoreData.score,
            created_at: scoreData.created_at
          })
        }
      );

      if (result.success) {
        // Si mode expert, envoyer aussi au leaderboard
        if (scoreData.is_expert) {
          await sendToLeaderboard(scoreData);
        }
        removePendingScore(scoreData.game_id);
        console.log(`✅ Score en attente envoyé: ${scoreData.score} pts`);
      }
    } catch (e) {
      console.error("Erreur envoi score en attente", e);
    }
  }
}

// Envoyer au leaderboard 3x3 (fonction utilitaire)
async function sendToLeaderboard(scoreData) {
  const { player_id, pseudo, score, created_at } = scoreData;

  // Vérifier le score existant
  let existingScore = 0;
  try {
    const checkResult = await fetchWithRetry(
      `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=score&player_id=eq.${player_id}&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );

    if (checkResult.success) {
      const data = await checkResult.response.json();
      existingScore = data.length > 0 ? (data[0].score || 0) : 0;
    }
  } catch (e) {
    console.error("Erreur vérification score existant", e);
  }

  // Mettre à jour ou créer si meilleur score
  if (score > existingScore) {
    if (existingScore > 0) {
      // PATCH
      await fetchWithRetry(
        `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?player_id=eq.${player_id}`,
        {
          method: "PATCH",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify({ pseudo, score, created_at })
        }
      );
    } else {
      // POST
      await fetchWithRetry(
        `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}`,
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify({ player_id, pseudo, score, created_at })
        }
      );
    }
  }
}

// Meilleur score sauvegardé par mode
export function getBestScore(mode, boardSize) {
  const key = `wb_best_${mode}_${boardSize || ''}`;
  const saved = localStorage.getItem(key);
  return saved ? parseInt(saved, 10) : 0;
}

export function saveBestScore(mode, boardSize, score) {
  const key = `wb_best_${mode}_${boardSize || ''}`;
  localStorage.setItem(key, score.toString());
}

// Modal leaderboard

export function openLeaderboardModal() {
  const modal = document.getElementById("leaderboardModal");
  if (modal) {
    // Ajouter classe au body (le CSS gère le blocage du scroll)
    document.body.classList.add("modal-open");

    modal.classList.add("active");
    loadLeaderboardIntoModal();
  }
}

export function closeLeaderboardModal() {
  const modal = document.getElementById("leaderboardModal");
  if (modal) {
    modal.classList.remove("active");

    // Rendre le scroll au body
    document.body.classList.remove("modal-open");
  }
}

function loadLeaderboardIntoModal() {
  const modalList = document.getElementById("leaderboardModalList");
  if (!modalList) return;

  modalList.innerHTML = '<li style="text-align:center; padding:20px; color:#aaa;">Chargement...</li>';

  (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=pseudo,score,created_at&order=score.desc&limit=50`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      modalList.innerHTML = "";
      if (!data.length) {
        modalList.innerHTML = '<li style="text-align:center; padding:20px; color:#aaa;">Aucun score pour l\'instant.</li>';
        return;
      }

      // Label Top 50
      const headerLi = document.createElement("li");
      headerLi.style.cssText = "text-align:center; padding:3px 8px; font-size:0.75rem; color:#aaa; border-bottom:1px solid #333; margin-bottom:2px; list-style:none; pointer-events:none;";
      headerLi.textContent = "— Top 50 —";
      modalList.appendChild(headerLi);

      const currentPseudo = getSavedPseudo();
      let playerInTop50 = false;

      data.forEach((row, index) => {
        if (currentPseudo && row.pseudo === currentPseudo) playerInTop50 = true;
        const li = document.createElement("li");
        let itemClass = "";
        let rankIcon = "";

        // Top 3 styling
        if (index === 0) {
          itemClass = "leaderboard-top-1";
          rankIcon = "🥇 ";
        } else if (index === 1) {
          itemClass = "leaderboard-top-2";
          rankIcon = "🥈 ";
        } else if (index === 2) {
          itemClass = "leaderboard-top-3";
          rankIcon = "🥉 ";
        }

        li.className = itemClass;
        const isMe3x3Modal = currentPseudo && row.pseudo === currentPseudo && index >= 3;
        li.innerHTML = `
          <span class="lb-rank">${rankIcon}#${index + 1}</span>
          <span class="lb-name" ${isMe3x3Modal ? 'style="color:#5dade2;font-weight:600;"' : ""}>${row.pseudo || "Anonyme"}</span>
          <span class="lb-score">${row.score} pts</span>
        `;
        modalList.appendChild(li);
      });

      // Message bas de liste
      const footerLi = document.createElement("li");
      footerLi.style.cssText = "text-align:center; padding:6px 8px; font-size:0.75rem; color:#aaa; border-top:1px solid #333; margin-top:2px; list-style:none; pointer-events:none;";
      footerLi.textContent = "Classement limité au Top 50";
      modalList.appendChild(footerLi);

      // Si le joueur n'est pas dans le top 50, afficher sa position
      if (currentPseudo && !playerInTop50) {
        try {
          const playerRes = await fetch(
            `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=pseudo,score&pseudo=eq.${encodeURIComponent(currentPseudo)}&order=score.desc&limit=1`,
            { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
          );
          const playerData = await playerRes.json();
          if (playerData.length) {
            const playerRow = playerData[0];
            const countRes = await fetch(
              `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=count&score=gt.${playerRow.score}`,
              { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
            );
            const countData = await countRes.json();
            const playerRank = (countData[0]?.count ?? 0) + 1;

            const sepLi = document.createElement("li");
            sepLi.style.cssText = "text-align:center; padding:4px; color:#aaa; font-size:0.75rem; list-style:none; pointer-events:none;";
            sepLi.textContent = "• • •";
            modalList.appendChild(sepLi);

            const li = document.createElement("li");
            li.style.cssText = "border:1px solid #e67e22; border-radius:6px;";
            li.innerHTML = `
              <span class="lb-rank">#${playerRank}</span>
              <span class="lb-name">${playerRow.pseudo || "Anonyme"}</span>
              <span class="lb-score">${playerRow.score} pts</span>
            `;
            modalList.appendChild(li);
          }
        } catch (e) {
          // Ne pas bloquer si la requête joueur échoue
        }
      }
    } catch {
      modalList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement.</li>';
    }
  })();
  
  const globalModalList = document.getElementById("globalRankingModalList");
  if (!globalModalList) return;

  globalModalList.innerHTML = '<li style="text-align:center; padding:20px; color:#aaa;">Chargement...</li>';

  (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/global_ranking?select=pseudo,best_3x3,best_4x4,best_5x5,total_score&order=total_score.desc&limit=50`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      globalModalList.innerHTML = "";
      if (!data.length) {
        globalModalList.innerHTML = '<li style="text-align:center; padding:20px; color:#aaa;">Aucun joueur classé.</li>';
        return;
      }

      // Label Top 50
      const headerLi = document.createElement("li");
      headerLi.style.cssText = "text-align:center; padding:3px 8px; font-size:0.75rem; color:#aaa; border-bottom:1px solid #333; margin-bottom:2px; list-style:none; pointer-events:none;";
      headerLi.textContent = "— Top 50 —";
      globalModalList.appendChild(headerLi);

      const currentPseudo = getSavedPseudo();
      let playerInTop50 = false;

      data.forEach((row, index) => {
        if (currentPseudo && row.pseudo === currentPseudo) playerInTop50 = true;
        const li = document.createElement("li");
        let itemClass = "";
        let rankIcon = "";

        // Top 3 styling
        if (index === 0) {
          itemClass = "leaderboard-top-1";
          rankIcon = "🥇 ";
        } else if (index === 1) {
          itemClass = "leaderboard-top-2";
          rankIcon = "🥈 ";
        } else if (index === 2) {
          itemClass = "leaderboard-top-3";
          rankIcon = "🥉 ";
        }

        const best3 = row.best_3x3 ?? 0;
        const best4 = row.best_4x4 ?? 0;
        const best5 = row.best_5x5 ?? 0;
        li.className = itemClass;
        const isMeGlobalModal = currentPseudo && row.pseudo === currentPseudo && index >= 3;
        li.innerHTML = `
          <span class="lb-rank">${rankIcon}#${index + 1}</span>
          <span class="lb-name" ${isMeGlobalModal ? 'style="color:#5dade2;font-weight:600;"' : ""}>${row.pseudo || "Anonyme"}</span>
          <span class="lb-score">${row.total_score} pts</span>
          <span style="margin-left:auto; font-size:0.85rem; color:#95a5a6;">${best3}/${best4}/${best5}</span>
        `;
        globalModalList.appendChild(li);
      });

      // Message bas de liste
      const footerLiM = document.createElement("li");
      footerLiM.style.cssText = "text-align:center; padding:6px 8px; font-size:0.75rem; color:#aaa; border-top:1px solid #333; margin-top:2px; list-style:none; pointer-events:none;";
      footerLiM.textContent = "Classement limité au Top 50";
      globalModalList.appendChild(footerLiM);

      // Si le joueur n'est pas dans le top 50, afficher sa position
      if (currentPseudo && !playerInTop50) {
        try {
          const playerRes = await fetch(
            `${SUPABASE_URL}/rest/v1/global_ranking?select=pseudo,best_3x3,best_4x4,best_5x5,total_score&pseudo=eq.${encodeURIComponent(currentPseudo)}&limit=1`,
            { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
          );
          const playerData = await playerRes.json();
          if (playerData.length) {
            const playerRow = playerData[0];
            const countRes = await fetch(
              `${SUPABASE_URL}/rest/v1/global_ranking?select=count&total_score=gt.${playerRow.total_score}`,
              { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
            );
            const countData = await countRes.json();
            const playerRank = (countData[0]?.count ?? 0) + 1;

            const sepLi = document.createElement("li");
            sepLi.style.cssText = "text-align:center; padding:4px; color:#aaa; font-size:0.75rem; list-style:none; pointer-events:none;";
            sepLi.textContent = "• • •";
            globalModalList.appendChild(sepLi);

            const li = document.createElement("li");
            li.style.cssText = "border:1px solid #e67e22; border-radius:6px;";
            const best3 = playerRow.best_3x3 ?? 0;
            const best4 = playerRow.best_4x4 ?? 0;
            const best5 = playerRow.best_5x5 ?? 0;
            li.innerHTML = `
              <span class="lb-rank">#${playerRank}</span>
              <span class="lb-name">${playerRow.pseudo || "Anonyme"}</span>
              <span class="lb-score">${playerRow.total_score} pts</span>
              <span style="margin-left:auto; font-size:0.85rem; color:#95a5a6;">${best3}/${best4}/${best5}</span>
            `;
            globalModalList.appendChild(li);
          }
        } catch (e) {
          // Ne pas bloquer si la requête joueur échoue
        }
      }
    } catch {
      globalModalList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement.</li>';
    }
  })();
}

// Listeners modal (à initialiser dans game.js)
document.addEventListener("DOMContentLoaded", function() {
  const leaderboardBtn = document.getElementById("leaderboardToggleBtn");
  if (leaderboardBtn) {
    leaderboardBtn.addEventListener("click", openLeaderboardModal);
  }
  
  const closeBtn = document.getElementById("closeLeaderboardModal");
  if (closeBtn) {
    closeBtn.addEventListener("click", closeLeaderboardModal);
  }
  
  const modal = document.getElementById("leaderboardModal");
  if (modal) {
    modal.addEventListener("click", function(e) {
      if (e.target === modal) {
        closeLeaderboardModal();
      }
    });
  }
});

// Classement Expert
export async function loadExpertLeaderboard() {
  if (!leaderboardList) return;
  leaderboardList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Chargement...</li>';
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=pseudo,score,created_at&order=score.desc&limit=50`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (!res.ok) throw new Error("Erreur leaderboard");
    const data = await res.json();
    leaderboardList.innerHTML = "";
    if (!data.length) {
      leaderboardList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Aucun score pour l\'instant.</li>';
      return;
    }

    // Label Top 50
    const headerLi = document.createElement("li");
    headerLi.style.cssText = "text-align:center; padding:3px 8px; font-size:0.7rem; color:#aaa; border-bottom:1px solid #333; margin-bottom:2px; list-style:none; pointer-events:none;";
    headerLi.textContent = "— Top 50 —";
    leaderboardList.appendChild(headerLi);

    const currentPseudo = getSavedPseudo();
    let playerInTop50 = false;

    data.forEach((row, index) => {
      if (currentPseudo && row.pseudo === currentPseudo) playerInTop50 = true;
      const li = document.createElement("li");
      let itemClass = "leaderboard-item";
      let rankIcon = "";

      // Top 3 styling
      if (index === 0) {
        itemClass += " leaderboard-top-1";
        rankIcon = "🥇 ";
      } else if (index === 1) {
        itemClass += " leaderboard-top-2";
        rankIcon = "🥈 ";
      } else if (index === 2) {
        itemClass += " leaderboard-top-3";
        rankIcon = "🥉 ";
      }

      li.className = itemClass;
      const isMe3x3 = currentPseudo && row.pseudo === currentPseudo && index >= 3;
      li.innerHTML = `
        <span class="lb-rank">${rankIcon}#${index + 1}</span>
        <span class="lb-name" ${isMe3x3 ? 'style="color:#5dade2;font-weight:600;"' : ""}>${row.pseudo || "Anonyme"}</span>
        <span class="lb-score">${row.score} pts</span>
      `;
      leaderboardList.appendChild(li);
    });

    // Message bas de liste
    const footerLi = document.createElement("li");
    footerLi.style.cssText = "text-align:center; padding:6px 8px; font-size:0.7rem; color:#aaa; border-top:1px solid #333; margin-top:2px; list-style:none; pointer-events:none;";
    footerLi.textContent = "Classement limité au Top 50";
    leaderboardList.appendChild(footerLi);

    // Si le joueur n'est pas dans le top 50, afficher sa position
    if (currentPseudo && !playerInTop50) {
      try {
        const playerRes = await fetch(
          `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=pseudo,score&pseudo=eq.${encodeURIComponent(currentPseudo)}&order=score.desc&limit=1`,
          { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
        );
        const playerData = await playerRes.json();
        if (playerData.length) {
          const playerRow = playerData[0];
          const countRes = await fetch(
            `${SUPABASE_URL}/rest/v1/${LEADERBOARD_TABLE}?select=count&score=gt.${playerRow.score}`,
            { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
          );
          const countData = await countRes.json();
          const playerRank = (countData[0]?.count ?? 0) + 1;

          const sepLi = document.createElement("li");
          sepLi.style.cssText = "text-align:center; padding:4px; color:#aaa; font-size:0.75rem; list-style:none; pointer-events:none;";
          sepLi.textContent = "• • •";
          leaderboardList.appendChild(sepLi);

          const li = document.createElement("li");
          li.className = "leaderboard-item";
          li.style.cssText = "border:1px solid #e67e22; border-radius:6px;";
          li.innerHTML = `
            <span class="lb-rank">#${playerRank}</span>
            <span class="lb-name">${playerRow.pseudo || "Anonyme"}</span>
            <span class="lb-score">${playerRow.score} pts</span>
          `;
          leaderboardList.appendChild(li);
        }
      } catch (e) {
        // Ne pas bloquer si la requête joueur échoue
      }
    }
  } catch (e) {
    console.error(e);
    leaderboardList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement classement 3x3.</li>';
  }
}

// Classement Global
export async function loadGlobalRanking() {
  if (!globalRankingList) return;

  globalRankingList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Chargement...</li>';

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/global_ranking?select=pseudo,best_3x3,best_4x4,best_5x5,total_score&order=total_score.desc&limit=50`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
      }
    );

    if (!res.ok) throw new Error("Erreur classement global");

    const data = await res.json();
    globalRankingList.innerHTML = "";

    if (!data.length) {
      globalRankingList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Aucun joueur classé pour l\'instant.</li>';
      return;
    }

    // Label Top 50
    const headerLi = document.createElement("li");
    headerLi.style.cssText = "text-align:center; padding:3px 8px; font-size:0.7rem; color:#aaa; border-bottom:1px solid #333; margin-bottom:2px; list-style:none; pointer-events:none;";
    headerLi.textContent = "— Top 50 —";
    globalRankingList.appendChild(headerLi);

    const currentPseudo = getSavedPseudo();
    let playerInTop50 = false;

    data.forEach((row, index) => {
      if (currentPseudo && row.pseudo === currentPseudo) playerInTop50 = true;
      const li = document.createElement("li");
      let itemClass = "leaderboard-item";
      let rankIcon = "";

      // Top 3 styling
      if (index === 0) {
        itemClass += " leaderboard-top-1";
        rankIcon = "🥇 ";
      } else if (index === 1) {
        itemClass += " leaderboard-top-2";
        rankIcon = "🥈 ";
      } else if (index === 2) {
        itemClass += " leaderboard-top-3";
        rankIcon = "🥉 ";
      }

      const best3 = row.best_3x3 ?? 0;
      const best4 = row.best_4x4 ?? 0;
      const best5 = row.best_5x5 ?? 0;

      li.className = itemClass;
      const isMeGlobal = currentPseudo && row.pseudo === currentPseudo && index >= 3;
      li.innerHTML = `
        <span class="lb-rank">${rankIcon}#${index + 1}</span>
        <span class="lb-name" ${isMeGlobal ? 'style="color:#5dade2;font-weight:600;"' : ""}>${row.pseudo || "Anonyme"}</span>
        <span class="lb-score" style="color:#27ae60;">${row.total_score} pts</span>
        <span style="margin-left:auto; font-size:0.75rem; color:#95a5a6;">
          ${best3}/${best4}/${best5}
        </span>
      `;
      globalRankingList.appendChild(li);
    });

    // Message bas de liste
    const footerLi = document.createElement("li");
    footerLi.style.cssText = "text-align:center; padding:6px 8px; font-size:0.7rem; color:#aaa; border-top:1px solid #333; margin-top:2px; list-style:none; pointer-events:none;";
    footerLi.textContent = "Classement limité au Top 50";
    globalRankingList.appendChild(footerLi);

    // Si le joueur n'est pas dans le top 50, afficher sa position
    if (currentPseudo && !playerInTop50) {
      try {
        const playerRes = await fetch(
          `${SUPABASE_URL}/rest/v1/global_ranking?select=pseudo,best_3x3,best_4x4,best_5x5,total_score&pseudo=eq.${encodeURIComponent(currentPseudo)}&limit=1`,
          { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
        );
        const playerData = await playerRes.json();
        if (playerData.length) {
          const playerRow = playerData[0];
          const countRes = await fetch(
            `${SUPABASE_URL}/rest/v1/global_ranking?select=count&total_score=gt.${playerRow.total_score}`,
            { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
          );
          const countData = await countRes.json();
          const playerRank = (countData[0]?.count ?? 0) + 1;

          const sepLi = document.createElement("li");
          sepLi.style.cssText = "text-align:center; padding:4px; color:#aaa; font-size:0.75rem; list-style:none; pointer-events:none;";
          sepLi.textContent = "• • •";
          globalRankingList.appendChild(sepLi);

          const li = document.createElement("li");
          li.className = "leaderboard-item";
          li.style.cssText = "border:1px solid #e67e22; border-radius:6px;";
          const best3 = playerRow.best_3x3 ?? 0;
          const best4 = playerRow.best_4x4 ?? 0;
          const best5 = playerRow.best_5x5 ?? 0;
          li.innerHTML = `
            <span class="lb-rank">#${playerRank}</span>
            <span class="lb-name">${playerRow.pseudo || "Anonyme"}</span>
            <span class="lb-score" style="color:#27ae60;">${playerRow.total_score} pts</span>
            <span style="margin-left:auto; font-size:0.75rem; color:#95a5a6;">
              ${best3}/${best4}/${best5}
            </span>
          `;
          globalRankingList.appendChild(li);
        }
      } catch (e) {
        // Ne pas bloquer si la requête joueur échoue
      }
    }
  } catch (err) {
    console.error(err);
    globalRankingList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Impossible de charger le classement global.</li>';
  }
}

// Log des mots trouvés
// IMPORTANT: Enregistre UNIQUEMENT les parties ranked (pas les replays, pas le hors-ranked)
// Les mots 3x3 sont enregistrés UNIQUEMENT pour "Mes Stats 3x3", jamais dans la Collection Globale
export async function logWordFind(word, mode) {
  const playerId = getPLAYER_ID();
  if (!playerId) {
    // Pas de joueur connecté, ne pas enregistrer
    return;
  }

  // Ne pas enregistrer si c'est un replay (rejouer la même grille)
  if (state.isReplayMode) {
    return;
  }

  // Ne pas enregistrer si ce n'est pas une partie ranked
  // Ranked = mode Expert 3x3 OU mode ranked 4x4/5x5
  if (!state.isRankedEligible && !state.isExpertMode) {
    return;
  }

  try {
    // Déterminer si c'est du 3x3 (expert3x3 ou mode 3x3)
    const is3x3 = mode === "expert3x3" || mode === "3x3" || (state.isExpertMode && state.gridSize === 3);

    // Récupérer le pseudo du joueur connecté
    const player = getCurrentPlayer();
    const pseudo = player ? player.pseudo : null;

    // Toujours enregistrer dans word_finds pour les stats joueur (y compris 3x3)
    // Le mode est enregistré tel quel, et la collection globale filtre côté client
    const wordData = {
      word: word,
      length: word.length,
      board_size: state.gridSize,
      mode: mode, // Le mode est enregistré (expert3x3, 4x4, 5x5, etc.)
      player_id: playerId,
      pseudo: pseudo, // Pseudo du joueur pour identifier qui a trouvé le mot
      game_id: state.currentGameId,
      is_challenge: state.isChallengeActive,
      time_left: state.challengeTimeLeft,
      score_after: state.currentScore
    };
    
    await fetch(`${SUPABASE_URL}/rest/v1/word_finds`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(wordData)
    });
    
    // Note: La collection globale est filtrée côté client dans loadGlobalStats
    // pour exclure tous les mots avec mode="expert3x3" ou mode="3x3"
  } catch (e) { 
    console.error("Log error", e); 
  }
}

// Stats
// Fonction pour charger les totaux globaux (Total trouvés + Mots uniques)
async function loadGlobalTotals() {
  if (!totalWordsVal || !uniqueWordsVal) return;

  totalWordsVal.textContent = "...";
  uniqueWordsVal.textContent = "...";

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/word_finds?select=word,mode,board_size`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (!response.ok) throw new Error("Erreur stats");
    const allData = await response.json();

    // Filtrer pour exclure les modes 3x3 (Collection Globale = 4x4 + 5x5 uniquement)
    const filteredData = allData.filter(item => {
      return item.mode !== "expert3x3" &&
             item.mode !== "3x3" &&
             item.board_size !== 3;
    });

    // Total trouvés (parties ranked 4x4/5x5 uniquement)
    totalWordsVal.textContent = filteredData.length.toString();

    // Mots uniques
    const uniqueWords = new Set(filteredData.map(item => item.word));
    uniqueWordsVal.textContent = uniqueWords.size.toString();
  } catch (e) {
    console.error("Erreur chargement totaux", e);
    totalWordsVal.textContent = "-";
    uniqueWordsVal.textContent = "-";
  }
}

// Fonction pour charger les meilleurs scores ranked du joueur
async function loadBestScores() {
  if (!bestScore3x3 || !bestScore4x4 || !bestScore5x5) return;

  // Afficher "..." pendant le chargement
  bestScore3x3.textContent = "...";
  bestScore4x4.textContent = "...";
  bestScore5x5.textContent = "...";

  const playerId = getPLAYER_ID();
  if (!playerId) {
    bestScore3x3.textContent = "-";
    bestScore4x4.textContent = "-";
    bestScore5x5.textContent = "-";
    return;
  }

  try {
    // Récupérer tous les scores du joueur depuis scores_chrono
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/${SCORES_CHRONO_TABLE}?select=mode,board_size,score&player_id=eq.${playerId}`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );

    if (!response.ok) throw new Error("Erreur chargement scores");
    const data = await response.json();

    // Trouver le meilleur score pour chaque mode
    let best3x3 = 0, best4x4 = 0, best5x5 = 0;

    data.forEach(item => {
      if (item.mode === "expert3x3" || item.board_size === 3) {
        if (item.score > best3x3) best3x3 = item.score;
      } else if (item.board_size === 4) {
        if (item.score > best4x4) best4x4 = item.score;
      } else if (item.board_size === 5) {
        if (item.score > best5x5) best5x5 = item.score;
      }
    });

    bestScore3x3.textContent = best3x3 > 0 ? best3x3 + " pts" : "-";
    bestScore4x4.textContent = best4x4 > 0 ? best4x4 + " pts" : "-";
    bestScore5x5.textContent = best5x5 > 0 ? best5x5 + " pts" : "-";

  } catch (e) {
    console.error("Erreur chargement best scores", e);
    bestScore3x3.textContent = "-";
    bestScore4x4.textContent = "-";
    bestScore5x5.textContent = "-";
  }
}

export function setStatsTab(tab) {
  // Charger les meilleurs scores ranked du joueur
  loadBestScores();

  if (!statsTabGlobal || !statsTabPlayer || !statsMyControls) {
    // Vérifier si le joueur est connecté avant de charger
    if (!isPlayerConnected()) {
      if (statsWordList) {
        statsWordList.innerHTML = '<li style="text-align:center; padding:20px; color:#e74c3c; font-weight:600;">Créez un compte ou connectez-vous pour accéder à vos statistiques.</li>';
      }
      return;
    }
    loadGlobalStats();
    return;
  }
  // Retirer la classe active de tous les onglets
  if (statsTabGlobal) statsTabGlobal.classList.remove("stats-tab-active");
  if (statsTabPlayer) statsTabPlayer.classList.remove("stats-tab-active");
  if (statsTabFavorites) statsTabFavorites.classList.remove("stats-tab-active");

  if (tab === "player") {
    if (statsTabPlayer) statsTabPlayer.classList.add("stats-tab-active");
    if (statsMyControls) statsMyControls.style.display = "block";
    // Vérifier si le joueur est connecté avant de charger
    if (!isPlayerConnected()) {
      if (statsMySummary) statsMySummary.textContent = "";
      if (statsWordList) {
        statsWordList.innerHTML = '<li style="text-align:center; padding:30px; color:#e74c3c; font-weight:600;">Créez un compte pour accéder à vos statistiques.</li>';
      }
      return;
    }
    loadPlayerStats("all");
  } else if (tab === "favorites") {
    if (statsTabFavorites) statsTabFavorites.classList.add("stats-tab-active");
    if (statsMyControls) statsMyControls.style.display = "none";
    if (statsMySummary) statsMySummary.textContent = "";
    loadFavoritesTab();
  } else {
    // Global
    if (statsTabGlobal) statsTabGlobal.classList.add("stats-tab-active");
    if (statsMyControls) statsMyControls.style.display = "none";
    if (statsMySummary) statsMySummary.textContent = "";
    // Vérifier si le joueur est connecté avant de charger Stats Global
    if (!isPlayerConnected()) {
      if (statsWordList) {
        statsWordList.innerHTML = '<li style="text-align:center; padding:30px; color:#e74c3c; font-weight:600;">Créez un compte pour accéder aux statistiques.</li>';
      }
      return;
    }
    loadGlobalStats();
  }
}

export async function loadGlobalStats() {
  if (!statsWordList) return;
  statsWordList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Chargement...</li>';

  try {
    // Récupérer TOUS les mots trouvés
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/word_finds?select=word,mode,board_size&order=word.asc`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (!response.ok) throw new Error("Erreur stats global");
    const allData = await response.json();

    // Filtrer pour exclure TOUS les modes 3x3
    // La Collection Globale ne contient QUE les modes 4x4 et 5x5 ranked
    const filteredData = allData.filter(item => {
      return item.mode !== "expert3x3" &&
             item.mode !== "3x3" &&
             item.board_size !== 3;
    });

    // Agrégation côté client (uniquement 4x4 et 5x5)
    const wordCounts = {};
    filteredData.forEach(item => {
      if (!wordCounts[item.word]) {
        wordCounts[item.word] = 0;
      }
      wordCounts[item.word]++;
    });

    // Convertir en tableau et trier par fréquence
    const sortedWords = Object.entries(wordCounts)
      .map(([word, count]) => ({ word, total_finds: count }))
      .sort((a, b) => b.total_finds - a.total_finds)
      .slice(0, 20);

    statsWordList.innerHTML = "";
    if (sortedWords.length === 0) {
      statsWordList.innerHTML = '<li style="text-align:center; padding:10px;">Aucune donnée (Stats = parties ranked 4x4/5x5 uniquement).</li>';
    } else {
      sortedWords.forEach((item, index) => {
        const li = document.createElement("li");
        li.className = "leaderboard-item";
        li.innerHTML = `<span class="lb-rank">#${index + 1}</span><span class="lb-name">${item.word}</span><span class="lb-score" style="color:#2c3e50;">${item.total_finds} fois</span>`;
        statsWordList.appendChild(li);
      });
    }
  } catch (e) {
    console.error(e);
    statsWordList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement stats.</li>';
  }
}

export async function loadPlayerStats(modeFilter) {
  if (!statsModeFilters || !statsMySummary || !statsWordList) {
    loadGlobalStats();
    return;
  }
  const buttons = statsModeFilters.querySelectorAll(".mode-filter");
  buttons.forEach((btn) => {
    if (btn.dataset.mode === modeFilter) btn.classList.add("active");
    else btn.classList.remove("active");
  });
  statsWordList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Chargement...</li>';

  try {
    const playerId = getPLAYER_ID();
    if (!playerId) return;
    let url = `${SUPABASE_URL}/rest/v1/word_stats_player?select=player_id,mode,board_size,word,total_finds&player_id=eq.${playerId}`;
    if (modeFilter === "expert3x3") url += `&mode=eq.expert3x3`;
    else if (modeFilter === "4x4") url += `&board_size=eq.4`;
    else if (modeFilter === "5x5") url += `&board_size=eq.5`;
    url += `&order=total_finds.desc&limit=50`;

    const response = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!response.ok) throw new Error("Erreur stats joueur");
    const data = await response.json();
    statsWordList.innerHTML = "";

    if (!data.length) {
      statsMySummary.textContent = "Aucune donnée pour ce mode (ou nouveau joueur).";
      statsWordList.innerHTML = '<li style="text-align:center; padding:10px;">Joue quelques parties pour voir tes stats ici 👀</li>';
      return;
    }
    const totalDistinct = data.length;
    const totalFinds = data.reduce((sum, item) => sum + (item.total_finds || 0), 0);
    const best = data[0];
    let modeLabel = "tous modes";
    if (modeFilter === "expert3x3") modeLabel = "mode Expert 3x3";
    else if (modeFilter === "4x4") modeLabel = "mode 4x4";
    else if (modeFilter === "5x5") modeLabel = "mode 5x5";

    statsMySummary.innerHTML = `Tu as trouvé <b>${totalFinds}</b> mots (<b>${totalDistinct}</b> uniques) en ${modeLabel}.<br>Ton mot le plus spammé : <b>${best.word}</b> (${best.total_finds} fois).`;
    data.forEach((item, index) => {
      const li = document.createElement("li");
      li.className = "leaderboard-item";
      const smallTag = item.mode === "expert3x3" ? "3x3" : item.board_size ? item.board_size + "x" + item.board_size : item.mode || "";
      li.innerHTML = `<span class="lb-rank">#${index + 1}</span><span class="lb-name">${item.word}</span><span class="lb-score">${item.total_finds} fois</span><span style="margin-left:auto; font-size:0.75rem; color:#95a5a6;">${smallTag}</span>`;
      statsWordList.appendChild(li);
    });
  } catch (e) {
    console.error(e);
    statsWordList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement de tes stats (vue SQL manquante ?).</li>';
    statsMySummary.textContent = "";
  }
}

// Score Expert - Enregistrement automatique amélioré
// NOUVELLE LOGIQUE : Vérifie la connexion joueur + enregistre seulement les records

export async function maybeOfferExpertScore(getCurrentModeFn) {
  if (!state.isRankedEligible) return;
  if (state.hasOfferedScore) return;
  if (state.currentScore <= 0) return;

  state.hasOfferedScore = true;
  const mode = getCurrentModeFn();
  const boardSize = state.gridSize;
  const currentScore = state.currentScore;
  
  // Vérifier si un joueur est connecté
  if (!isPlayerConnected()) {
    showFeedback("❗ Score non enregistré : tu n'as pas de profil joueur", "invalid");
    return;
  }
  
  // Vérifier si c'est un nouveau record
  const bestScore = getBestScore(mode, boardSize);
  const isNewRecord = currentScore > bestScore;
  
  const player = getCurrentPlayer();
  const pseudo = player ? player.pseudo : "Anonyme";
  
  if (isNewRecord) {
    // Nouveau record → enregistrer
    const success = await sendExpertScoreAutomatically(getCurrentModeFn, pseudo);
    if (success) {
      saveBestScore(mode, boardSize, currentScore);
      showFeedback(`✔️ Bravo, nouveau record enregistré ! ${currentScore} pts`, "valid");
    } else {
      // Score sauvegardé localement, sera envoyé plus tard
      saveBestScore(mode, boardSize, currentScore);
      showFeedback("⏳ Connexion instable - score sauvegardé, sera envoyé automatiquement", "invalid");
    }
  } else {
    // Pas de record → ne pas enregistrer
    showFeedback(`Partie terminée – score non enregistré car inférieur à ton record (${bestScore} pts).`, "invalid");
  }
}

// Fonction pour enregistrer automatiquement (sans modal)
// Version robuste avec retry et sauvegarde locale si échec
async function sendExpertScoreAutomatically(getCurrentModeFn, pseudo) {
  const playerId = getPLAYER_ID();
  if (!playerId) {
    console.error("Aucun player_id disponible");
    return false;
  }

  const mode = getCurrentModeFn();
  const boardSize = state.gridSize;
  const score = state.currentScore;
  const createdAt = new Date().toISOString();
  const gameId = state.currentGameId;

  // Données du score pour sauvegarde locale si besoin
  const scoreData = {
    player_id: playerId,
    pseudo,
    mode,
    board_size: boardSize,
    score,
    created_at: createdAt,
    game_id: gameId,
    is_expert: state.isExpertMode
  };

  try {
    // 1. Enregistrer dans scores_chrono avec retry
    const chronoResult = await fetchWithRetry(
      `${SUPABASE_URL}/rest/v1/${SCORES_CHRONO_TABLE}`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          player_id: playerId,
          pseudo,
          mode,
          board_size: boardSize,
          score,
          created_at: createdAt
        })
      }
    );

    if (!chronoResult.success) {
      // Échec après 3 tentatives → sauvegarder en local
      console.warn("⚠️ Échec envoi scores_chrono, sauvegarde locale...");
      savePendingScore(scoreData);
      throw new Error("Échec envoi scores_chrono");
    }

    // 2. Si mode Expert, enregistrer aussi dans le leaderboard 3x3
    if (state.isExpertMode) {
      await sendToLeaderboard(scoreData);
    }

    // Sauvegarder le pseudo pour la prochaine fois
    savePseudo(pseudo);

    // Mettre à jour le meilleur score local
    saveBestScore(mode, boardSize, score);

    return true;
  } catch (e) {
    console.error("Erreur enregistrement automatique", e);

    // Sauvegarder en local pour réessayer plus tard
    savePendingScore(scoreData);
    console.log("💾 Score sauvegardé localement, sera envoyé au prochain chargement");

    return false;
  }
}

export async function sendExpertScore(getCurrentModeFn) {
  if (!onlineScoreModal) return;
  const pseudo = onlinePseudoInput.value.trim() || "Anonyme";
  
  // Sauvegarder le pseudo IMMÉDIATEMENT pour les prochaines fois
  if (pseudo && pseudo !== "Anonyme") {
    savePseudo(pseudo);
  }
  
  // Enregistrer le score avec le nouveau pseudo
  const success = await sendExpertScoreAutomatically(getCurrentModeFn, pseudo);
  
  if (success) {
    const mode = getCurrentModeFn();
    const boardSize = state.gridSize;
    const score = state.currentScore;
    
    // Mettre à jour le meilleur score
    const bestScore = getBestScore(mode, boardSize);
    if (score > bestScore) {
      saveBestScore(mode, boardSize, score);
    }
    
    onlineScoreModal.style.display = "none";
    showFeedback("Pseudo sauvegardé ! Les prochains scores seront enregistrés automatiquement.", "valid");
    if (state.isExpertMode) loadExpertLeaderboard();
  } else {
    showFeedback("Erreur lors de l'envoi du score", "invalid");
  }
}

// ==========================================
// === MOTS FAVORIS ===
// ==========================================

// Cache local des favoris du joueur (Set de mots)
let playerFavoritesCache = new Set();

// Charger les favoris du joueur depuis Supabase
export async function fetchPlayerFavorites() {
  const playerId = getPLAYER_ID();
  if (!playerId) {
    playerFavoritesCache = new Set();
    return;
  }

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/favorite_words?select=word&player_id=eq.${playerId}`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );

    if (response.ok) {
      const data = await response.json();
      playerFavoritesCache = new Set(data.map(item => item.word));
    }
  } catch (e) {
    console.error("Erreur chargement favoris", e);
  }
}

// Vérifier si un mot est en favori (depuis le cache)
export function isFavorite(word) {
  return playerFavoritesCache.has(word);
}

// Ajouter un mot aux favoris
export async function addFavorite(word) {
  const playerId = getPLAYER_ID();
  if (!playerId) {
    showFeedback("Connecte-toi pour sauvegarder des favoris", "invalid");
    return false;
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/favorite_words`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        player_id: playerId,
        word: word,
        length: word.length
      })
    });

    if (response.ok || response.status === 201) {
      playerFavoritesCache.add(word);
      return true;
    } else if (response.status === 409) {
      // Doublon, déjà en favori
      playerFavoritesCache.add(word);
      return true;
    }
    return false;
  } catch (e) {
    console.error("Erreur ajout favori", e);
    return false;
  }
}

// Retirer un mot des favoris
export async function removeFavorite(word) {
  const playerId = getPLAYER_ID();
  if (!playerId) return false;

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/favorite_words?player_id=eq.${playerId}&word=eq.${encodeURIComponent(word)}`,
      {
        method: "DELETE",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`
        }
      }
    );

    if (response.ok || response.status === 204) {
      playerFavoritesCache.delete(word);
      return true;
    }
    return false;
  } catch (e) {
    console.error("Erreur suppression favori", e);
    return false;
  }
}

// État local pour les favoris (tri, filtre, recherche)
let favoritesData = [];
let favoritesSort = "length"; // length, alpha, date
let favoritesLengthFilter = "all"; // all, 4, 5, 6, 7, 8, 9+
let favoritesSearch = "";

// Charger et afficher les favoris dans l'onglet Stats
export async function loadFavoritesTab() {
  if (!statsWordList) return;

  const playerId = getPLAYER_ID();
  if (!playerId) {
    if (statsMySummary) statsMySummary.innerHTML = "";
    statsWordList.innerHTML = '<li style="text-align:center; padding:30px; color:#e74c3c; font-weight:600;">Connecte-toi pour voir tes favoris.</li>';
    return;
  }

  if (statsMySummary) statsMySummary.innerHTML = "";
  statsWordList.innerHTML = '<li style="text-align:center; padding:10px; color:#aaa;">Chargement...</li>';

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/favorite_words?select=word,length,created_at&player_id=eq.${playerId}`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );

    if (!response.ok) throw new Error("Erreur chargement favoris");

    favoritesData = await response.json();
    renderFavoritesUI();

  } catch (e) {
    console.error(e);
    statsWordList.innerHTML = '<li style="text-align:center; color:#e74c3c;">Erreur chargement favoris.</li>';
  }
}

// Rendu complet de l'UI favoris
function renderFavoritesUI() {
  if (!statsWordList) return;
  statsWordList.innerHTML = "";

  if (favoritesData.length === 0) {
    if (statsMySummary) statsMySummary.innerHTML = "";
    statsWordList.innerHTML = `
      <li style="text-align:center; padding:30px; color:#888;">
        <div style="font-size:3em; margin-bottom:10px;">⭐</div>
        <div style="font-weight:600; margin-bottom:8px;">Aucun mot favori</div>
        <small style="color:#aaa;">Clique sur ☆ dans les solutions pour en ajouter !</small>
      </li>`;
    return;
  }

  // Trouver le mot le plus long
  const longestWord = favoritesData.reduce((a, b) => a.length > b.length ? a : b);

  // Résumé avec stats
  if (statsMySummary) {
    statsMySummary.innerHTML = `
      <div style="display:flex; justify-content:center; gap:20px; flex-wrap:wrap; margin-bottom:5px;">
        <div style="text-align:center;">
          <div style="font-size:1.8em; font-weight:900; color:#f1c40f;">⭐ ${favoritesData.length}</div>
          <div style="font-size:0.75em; color:#888; text-transform:uppercase;">favoris</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:1.1em; font-weight:700; color:#3498db;">${longestWord.word}</div>
          <div style="font-size:0.75em; color:#888;">${longestWord.length} lettres</div>
        </div>
      </div>
    `;
  }

  // Créer le conteneur des contrôles
  const controlsContainer = document.createElement("li");
  controlsContainer.className = "fav-controls";
  controlsContainer.innerHTML = `
    <div style="padding:12px; background:#f8f9fa; border-radius:12px; margin-bottom:10px;">
      <!-- Barre de recherche -->
      <div style="margin-bottom:10px;">
        <input type="text" id="favSearchInput" placeholder="🔍 Rechercher un mot..."
          style="width:100%; padding:10px 15px; border:2px solid #e0e0e0; border-radius:25px; font-size:0.95rem; outline:none; transition:border-color 0.2s;"
          value="${favoritesSearch}">
      </div>

      <!-- Boutons de tri + Filtre longueur -->
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <button class="fav-sort-btn ${favoritesSort === 'length' ? 'active' : ''}" data-sort="length">
          📏 Longueur
        </button>
        <button class="fav-sort-btn ${favoritesSort === 'alpha' ? 'active' : ''}" data-sort="alpha">
          🔤 A-Z
        </button>
        <button class="fav-sort-btn ${favoritesSort === 'date' ? 'active' : ''}" data-sort="date">
          📅 Récent
        </button>
        <select id="favLengthFilter" class="fav-length-select">
          <option value="all" ${favoritesLengthFilter === 'all' ? 'selected' : ''}>Toutes longueurs</option>
          <option value="4" ${favoritesLengthFilter === '4' ? 'selected' : ''}>4 lettres</option>
          <option value="5" ${favoritesLengthFilter === '5' ? 'selected' : ''}>5 lettres</option>
          <option value="6" ${favoritesLengthFilter === '6' ? 'selected' : ''}>6 lettres</option>
          <option value="7" ${favoritesLengthFilter === '7' ? 'selected' : ''}>7 lettres</option>
          <option value="8" ${favoritesLengthFilter === '8' ? 'selected' : ''}>8 lettres</option>
          <option value="9+" ${favoritesLengthFilter === '9+' ? 'selected' : ''}>9+ lettres</option>
        </select>
      </div>
    </div>
  `;
  statsWordList.appendChild(controlsContainer);

  // Style des boutons (injecté dynamiquement) - toujours remplacer
  let existingStyle = document.getElementById("fav-styles");
  if (existingStyle) existingStyle.remove();
  const style = document.createElement("style");
  style.id = "fav-styles";
    style.textContent = `
      .fav-sort-btn {
        padding: 6px 12px;
        border: 2px solid #e0e0e0;
        border-radius: 20px;
        background: white;
        font-size: 0.8rem;
        font-weight: 600;
        color: #666;
        cursor: pointer;
        transition: all 0.2s;
      }
      .fav-sort-btn:hover {
        border-color: #f1c40f;
        color: #333;
      }
      .fav-sort-btn.active {
        background: linear-gradient(135deg, #f1c40f, #f39c12);
        border-color: #f39c12;
        color: white;
      }
      .fav-length-select {
        padding: 6px 10px;
        border: 2px solid #e0e0e0;
        border-radius: 15px;
        background: white;
        font-size: 0.8rem;
        font-weight: 600;
        color: #666;
        cursor: pointer;
        outline: none;
        transition: all 0.2s;
      }
      .fav-length-select:hover, .fav-length-select:focus {
        border-color: #3498db;
      }
      .fav-word-item {
        display: flex;
        align-items: center;
        padding: 10px 12px;
        border-bottom: 1px solid #f0f0f0;
        transition: background-color 0.2s, transform 0.2s;
      }
      .fav-word-item:hover {
        background-color: #fef9e7;
      }
      .fav-word-item.removing {
        transform: translateX(100%);
        opacity: 0;
      }
      .fav-word-text {
        font-weight: 700;
        color: #333;
        font-size: 1rem;
        margin-right: 6px;
      }
      .fav-word-length {
        background: #f0f0f0;
        color: #666;
        padding: 2px 6px;
        border-radius: 8px;
        font-size: 0.7rem;
        font-weight: 600;
      }
      .fav-remove {
        display: inline-block;
        width: 16px;
        height: 16px;
        line-height: 16px;
        text-align: center;
        background: #e74c3c;
        color: #fff;
        border-radius: 50%;
        font-size: 10px;
        cursor: pointer;
        margin-left: auto;
      }
      .fav-remove:hover {
        background: #c0392b;
      }
      #favSearchInput:focus {
        border-color: #f1c40f;
      }
    `;
  document.head.appendChild(style);

  // Filtrer et trier les données
  let filtered = [...favoritesData];

  // Filtre par recherche
  if (favoritesSearch) {
    const search = favoritesSearch.toUpperCase();
    filtered = filtered.filter(item => item.word.includes(search));
  }

  // Filtre par longueur
  if (favoritesLengthFilter !== "all") {
    if (favoritesLengthFilter === "9+") {
      filtered = filtered.filter(item => item.length >= 9);
    } else {
      const len = parseInt(favoritesLengthFilter);
      filtered = filtered.filter(item => item.length === len);
    }
  }

  // Tri
  if (favoritesSort === "length") {
    filtered.sort((a, b) => b.length - a.length || a.word.localeCompare(b.word));
  } else if (favoritesSort === "alpha") {
    filtered.sort((a, b) => a.word.localeCompare(b.word));
  } else if (favoritesSort === "date") {
    filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  // Afficher le nombre de résultats filtrés
  if (filtered.length !== favoritesData.length) {
    const countLi = document.createElement("li");
    countLi.style.cssText = "text-align:center; padding:8px; color:#888; font-size:0.85rem; border-bottom:1px solid #eee;";
    countLi.textContent = `${filtered.length} mot${filtered.length > 1 ? 's' : ''} trouvé${filtered.length > 1 ? 's' : ''}`;
    statsWordList.appendChild(countLi);
  }

  // Afficher les mots
  if (filtered.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.style.cssText = "text-align:center; padding:20px; color:#888;";
    emptyLi.innerHTML = "Aucun mot ne correspond 🔍";
    statsWordList.appendChild(emptyLi);
  } else {
    filtered.forEach((item) => {
      const li = document.createElement("li");
      li.className = "fav-word-item";
      li.dataset.word = item.word;
      li.innerHTML = `
        <span class="fav-word-text">${item.word}</span>
        <span class="fav-word-length">${item.length}</span>
        <span class="fav-remove" role="button">✕</span>
      `;
      statsWordList.appendChild(li);
    });
  }

  // Event listeners
  setupFavoritesEventListeners();
}

// Configurer les event listeners pour les favoris
function setupFavoritesEventListeners() {
  // Recherche
  const searchInput = document.getElementById("favSearchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      favoritesSearch = e.target.value;
      renderFavoritesUI();
      // Remettre le focus sur l'input après re-render
      setTimeout(() => {
        const newInput = document.getElementById("favSearchInput");
        if (newInput) {
          newInput.focus();
          newInput.setSelectionRange(newInput.value.length, newInput.value.length);
        }
      }, 0);
    });
  }

  // Boutons de tri
  document.querySelectorAll(".fav-sort-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      favoritesSort = btn.dataset.sort;
      renderFavoritesUI();
    });
  });

  // Filtre par longueur (dropdown)
  const lengthSelect = document.getElementById("favLengthFilter");
  if (lengthSelect) {
    lengthSelect.addEventListener("change", () => {
      favoritesLengthFilter = lengthSelect.value;
      renderFavoritesUI();
    });
  }

  // Suppression avec animation
  document.querySelectorAll(".fav-remove").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const li = e.target.closest(".fav-word-item");
      const word = li.dataset.word;

      // Animation de suppression
      li.classList.add("removing");

      setTimeout(async () => {
        if (await removeFavorite(word)) {
          // Retirer du tableau local
          favoritesData = favoritesData.filter(item => item.word !== word);
          renderFavoritesUI();
        } else {
          li.classList.remove("removing");
        }
      }, 200);
    });
  });
}


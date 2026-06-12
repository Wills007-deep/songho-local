// Songho Local Version Game Engine and UI Controller

// --- Game State ---
let gameState = {
  board: Array(14).fill(5), // 0-6 South (bottom), 7-13 North (top)
  scores: {
    sud: 0,
    nord: 0
  },
  currentPlayer: 'sud', // 'sud' or 'nord'
  gameOver: false,
  winner: null,
  endReason: '',
  moves: []
};

// History for Undo/Redo
let historyList = [];
let historyIndex = -1;

// Audio Context for synthetic sound effects
let audioCtx = null;

// --- Initialize Game ---
document.addEventListener('DOMContentLoaded', () => {
  initBoardUI();
  saveStateToHistory();
  updateUI();
  setupEventListeners();
});

// Setup Audio Context on first interaction
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// Play a synthetic wood-click sound for seeds
function playSeedSound() {
  if (!audioCtx) return;
  
  // Create nodes
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  
  // Configure sound
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, audioCtx.currentTime); // Wood resonance frequency
  osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.05);
  
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(400, audioCtx.currentTime);
  filter.Q.setValueAtTime(3, audioCtx.currentTime);
  
  // Envelope
  gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
  
  // Start and stop
  osc.start();
  osc.stop(audioCtx.currentTime + 0.08);
}

// Play a score capture sound
function playCaptureSound() {
  if (!audioCtx) return;
  
  const now = audioCtx.currentTime;
  
  // Play two quick rising notes
  [330, 440, 660].forEach((freq, index) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + index * 0.06);
    
    gain.gain.setValueAtTime(0.15, now + index * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.01, now + index * 0.06 + 0.15);
    
    osc.start(now + index * 0.06);
    osc.stop(now + index * 0.06 + 0.15);
  });
}

// Generate Pits in DOM
function initBoardUI() {
  const rowNorth = document.getElementById('row-north');
  const rowSouth = document.getElementById('row-south');
  
  rowNorth.innerHTML = '';
  rowSouth.innerHTML = '';
  
  // North row: 7 to 13 (left to right visually, labeled N1 to N7)
  for (let i = 7; i <= 13; i++) {
    rowNorth.appendChild(createPitDOM(i));
  }
  
  // South row: 6 down to 0 (left to right visually, labeled S7 down to S1)
  for (let i = 6; i >= 0; i--) {
    rowSouth.appendChild(createPitDOM(i));
  }
}

function createPitDOM(index) {
  const container = document.createElement('div');
  container.className = 'pit-container';
  container.dataset.index = index;
  
  const pit = document.createElement('div');
  pit.className = 'pit';
  pit.id = `pit-${index}`;
  pit.addEventListener('click', () => handlePitClick(index));
  
  // Mark protected pits (first opponent pits: 0 for Nord, 7 for Sud)
  if (index === 0 || index === 7) {
    pit.classList.add('protected');
  }
  
  const badge = document.createElement('div');
  badge.className = 'seed-count-badge';
  badge.id = `badge-${index}`;
  badge.textContent = '0';
  
  // Pit Label below the pit (e.g., S1-S7, N1-N7)
  const label = document.createElement('div');
  label.className = 'pit-label';
  if (index >= 7 && index <= 13) {
    label.textContent = `N${index - 6}`;
  } else {
    label.textContent = `S${index + 1}`;
  }
  
  container.appendChild(pit);
  container.appendChild(badge);
  container.appendChild(label);
  return container;
}

// Setup static UI controls
function setupEventListeners() {
  document.getElementById('btn-restart').addEventListener('click', () => {
    initAudio();
    restartGame();
  });
  
  document.getElementById('btn-play-again').addEventListener('click', () => {
    document.getElementById('game-over-modal').classList.remove('open');
    restartGame();
  });
  
  document.getElementById('btn-undo').addEventListener('click', () => {
    initAudio();
    undo();
  });
  
  document.getElementById('btn-redo').addEventListener('click', () => {
    initAudio();
    redo();
  });

  // Liaison des boutons du drawer menu
  const btnUndoDrawer = document.getElementById('btn-undo-drawer');
  if (btnUndoDrawer) {
    btnUndoDrawer.addEventListener('click', () => {
      initAudio();
      undo();
    });
  }
  const btnRedoDrawer = document.getElementById('btn-redo-drawer');
  if (btnRedoDrawer) {
    btnRedoDrawer.addEventListener('click', () => {
      initAudio();
      redo();
    });
  }
  const btnRestartDrawer = document.getElementById('btn-restart-drawer');
  if (btnRestartDrawer) {
    btnRestartDrawer.addEventListener('click', () => {
      initAudio();
      restartGame();
    });
  }
  
  // Rules modal toggle
  const btnRules = document.getElementById('btn-rules');
  const rulesModal = document.getElementById('rules-modal');
  const modalClose = document.getElementById('modal-close');
  
  btnRules.addEventListener('click', () => {
    rulesModal.classList.add('open');
  });
  
  modalClose.addEventListener('click', () => {
    rulesModal.classList.remove('open');
  });
  
  rulesModal.addEventListener('click', (e) => {
    if (e.target === rulesModal) {
      rulesModal.classList.remove('open');
    }
  });
}

// Log game events
window.unseenLogCount = 0;
function logMessage(msg, type = 'default') {
  const consoleEl = document.getElementById('log-console');
  const drawerConsoleEl = document.getElementById('log-console-drawer');
  
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.textContent = msg;
  
  if (consoleEl) {
    consoleEl.appendChild(entry.cloneNode(true));
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }
  if (drawerConsoleEl) {
    drawerConsoleEl.appendChild(entry);
    drawerConsoleEl.scrollTop = drawerConsoleEl.scrollHeight;
  }

  // Incrémenter le badge si le drawer est fermé
  const drawer = document.getElementById('side-menu-drawer');
  if (drawer && !drawer.classList.contains('open')) {
    window.unseenLogCount++;
    const badge = document.getElementById('menu-badge');
    if (badge) {
      badge.textContent = window.unseenLogCount;
      badge.style.display = 'flex';
    }
  }
}

// --- History Logic ---
function saveStateToHistory() {
  // Truncate future states if we performed undo
  historyList = historyList.slice(0, historyIndex + 1);
  historyList.push(JSON.parse(JSON.stringify(gameState)));
  historyIndex++;
  updateHistoryButtons();
}

function updateHistoryButtons() {
  const undoDisabled = (historyIndex <= 0);
  const redoDisabled = (historyIndex >= historyList.length - 1);
  
  document.getElementById('btn-undo').disabled = undoDisabled;
  document.getElementById('btn-redo').disabled = redoDisabled;

  const btnUndoDrawer = document.getElementById('btn-undo-drawer');
  if (btnUndoDrawer) btnUndoDrawer.disabled = undoDisabled;
  const btnRedoDrawer = document.getElementById('btn-redo-drawer');
  if (btnRedoDrawer) btnRedoDrawer.disabled = redoDisabled;
}

function undo() {
  if (historyIndex > 0) {
    historyIndex--;
    gameState = JSON.parse(JSON.stringify(historyList[historyIndex]));
    updateUI();
    updateHistoryButtons();
    logMessage("Coup annulé.", "system");
  }
}

function redo() {
  if (historyIndex < historyList.length - 1) {
    historyIndex++;
    gameState = JSON.parse(JSON.stringify(historyList[historyIndex]));
    updateUI();
    updateHistoryButtons();
    logMessage("Coup rétabli.", "system");
  }
}

function restartGame() {
  gameState = {
    board: Array(14).fill(5),
    scores: {
      sud: 0,
      nord: 0
    },
    currentPlayer: 'sud',
    gameOver: false,
    winner: null,
    endReason: '',
    moves: []
  };
  historyList = [];
  historyIndex = -1;
  saveStateToHistory();
  
  const consoleEl = document.getElementById('log-console');
  if (consoleEl) consoleEl.innerHTML = '';
  const drawerConsoleEl = document.getElementById('log-console-drawer');
  if (drawerConsoleEl) drawerConsoleEl.innerHTML = '';
  
  logMessage("Nouvelle partie démarrée. C'est au Joueur Nord de jouer.", "system");
  
  updateUI();
  document.getElementById('game-over-modal').classList.remove('open');
}

// Récupérer le nom à afficher pour le joueur ('sud' -> 'Nord', 'nord' -> 'Sud')
function getPlayerDisplayName(playerKey) {
  if (playerKey === 'sud') return 'Nord';
  if (playerKey === 'nord') return 'Sud';
  return playerKey;
}

// --- Core UI Update ---
function updateUI() {
  const legalMoves = getLegalMoves(gameState.currentPlayer);
  
  // Highlight active player panel
  document.getElementById('panel-sud').className = `score-player left ${gameState.currentPlayer === 'sud' ? 'active' : ''}`;
  document.getElementById('panel-nord').className = `score-player right ${gameState.currentPlayer === 'nord' ? 'active' : ''}`;
  
  // Mettre à jour l'indicateur de tour
  const turnPlayerNameEl = document.getElementById('turn-player-name');
  if (turnPlayerNameEl) {
    turnPlayerNameEl.textContent = getPlayerDisplayName(gameState.currentPlayer);
  }
  
  // Update scores
  document.getElementById('score-sud').textContent = gameState.scores.sud;
  document.getElementById('score-nord').textContent = gameState.scores.nord;
  
  // Render pits and seeds
  for (let i = 0; i < 14; i++) {
    const pitEl = document.getElementById(`pit-${i}`);
    const badgeEl = document.getElementById(`badge-${i}`);
    const count = gameState.board[i];
    
    // Update Badge
    badgeEl.textContent = count;
    
    // Check if playable
    const isPlayerCamp = (gameState.currentPlayer === 'sud' && i >= 0 && i <= 6) ||
                         (gameState.currentPlayer === 'nord' && i >= 7 && i <= 13);
    const isPlayable = isPlayerCamp && count > 0 && legalMoves.includes(i) && !gameState.gameOver;
    
    pitEl.className = 'pit';
    if (isPlayable) pitEl.classList.add('playable');
    else pitEl.classList.add('disabled');
    
    // Grenier highlights
    if (count > 13) {
      pitEl.classList.add('grenier');
    }
    
    // Mark protected pits
    if (i === 0 || i === 7) {
      pitEl.classList.add('protected');
    }
    
    // Render Seeds inside pit
    renderSeeds(pitEl, count);
  }

  // Rendu des graines gagnées (scores) dans les grooves centraux (stores)
  renderStore('groove-left', gameState.scores.nord);
  renderStore('groove-right', gameState.scores.sud);

  // Mettre à jour le journal des coups si le hook est défini
  if (typeof window.onMovesUpdated === 'function') {
    window.onMovesUpdated(gameState.moves || []);
  }
}

// Rendu des graines gagnées dans les espaces réservés (grooves)
function renderStore(grooveId, score) {
  const grooveEl = document.getElementById(grooveId);
  if (!grooveEl) return;
  
  // Vider les anciennes graines et badges
  grooveEl.innerHTML = '';
  
  if (score > 0) {
    // Créer la pilule de score
    const badge = document.createElement('div');
    badge.className = 'store-badge';
    badge.textContent = score;
    grooveEl.appendChild(badge);
    
    // Rendre un groupe visuel de graines autour de la pilule (limité à 8 pour l'esthétique)
    const maxSeeds = Math.min(score, 8);
    for (let i = 0; i < maxSeeds; i++) {
      const seed = document.createElement('div');
      seed.className = 'seed';
      
      // Dispersion horizontale de part et d'autre de la pilule centrale
      const isLeft = i % 2 === 0;
      const xOffset = isLeft ? -20 - (Math.floor(i / 2) * 8) : 20 + (Math.floor(i / 2) * 8);
      const yOffset = (Math.random() - 0.5) * 8; // légère dispersion verticale
      
      seed.style.left = `calc(50% - 6px + ${xOffset}px)`;
      seed.style.top = `calc(50% - 6px + ${yOffset}px)`;
      
      // Ajout de légères variations de rotation et d'ombre
      seed.style.transform = `rotate(${Math.random() * 360}deg)`;
      
      grooveEl.appendChild(seed);
    }
  }
}

// Places seeds geometrically in a cluster
function renderSeeds(pitEl, count) {
  // Clear old seeds
  const existingSeeds = pitEl.querySelectorAll('.seed');
  existingSeeds.forEach(s => s.remove());
  
  // Generate seeds
  const maxSeedsToRender = Math.min(count, 15); // Cap rendering to avoid clutter
  for (let i = 0; i < maxSeedsToRender; i++) {
    const seed = document.createElement('div');
    seed.className = 'seed';
    
    // Calculate randomized position inside circular pit
    let angle, distance;
    if (i === 0) {
      angle = 0;
      distance = 0;
    } else {
      angle = (i * 0.9) + (Math.random() * 0.4);
      distance = Math.min(10 + (Math.floor(i / 5) * 6), 25);
    }
    
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    
    seed.style.left = `calc(50% - 7px + ${x}px)`;
    seed.style.top = `calc(50% - 7px + ${y}px)`;
    seed.style.transform = `rotate(${Math.random() * 360}deg)`;
    
    pitEl.appendChild(seed);
  }
  
  // If count is higher than rendering limit, show numerical overlay in future if desired,
  // but we already have the badge.
}

// --- Game Logic Engine ---

// Get all legal moves under solidarity constraints
function getLegalMoves(player) {
  const startIdx = (player === 'sud') ? 0 : 7;
  const endIdx = (player === 'sud') ? 6 : 13;
  const oppStartIdx = (player === 'sud') ? 7 : 0;
  const oppEndIdx = (player === 'sud') ? 13 : 6;
  
  // Get all non-empty pits in player's camp
  let playablePits = [];
  for (let i = startIdx; i <= endIdx; i++) {
    if (gameState.board[i] > 0) {
      playablePits.push(i);
    }
  }
  
  // Check if opponent's camp is currently empty
  let oppEmpty = true;
  for (let i = oppStartIdx; i <= oppEndIdx; i++) {
    if (gameState.board[i] > 0) {
      oppEmpty = false;
      break;
    }
  }
  
  if (!oppEmpty) {
    return playablePits; // Normal play, all non-empty pits are legal
  }
  
  // Opponent is empty: Solidarity rule applies. We MUST feed the opponent.
  // Evaluate each playable pit to see how many seeds it leaves in the opponent's camp.
  let movesFeedingOpponent = [];
  
  for (let pit of playablePits) {
    const simulation = simulateMove(pit);
    
    // Count seeds left in opponent's camp after simulation
    let oppSeeds = 0;
    for (let i = oppStartIdx; i <= oppEndIdx; i++) {
      oppSeeds += simulation.board[i];
    }
    
    movesFeedingOpponent.push({ pit: pit, seedsGiven: oppSeeds });
  }
  
  // Priority 1: Moves giving >= 7 seeds
  let priorityMoves = movesFeedingOpponent.filter(m => m.seedsGiven >= 7);
  if (priorityMoves.length > 0) {
    return priorityMoves.map(m => m.pit);
  }
  
  // Priority 2: Moves giving max possible seeds (> 0)
  let maxGiven = -1;
  movesFeedingOpponent.forEach(m => {
    if (m.seedsGiven > maxGiven) {
      maxGiven = m.seedsGiven;
    }
  });
  
  if (maxGiven > 0) {
    return movesFeedingOpponent.filter(m => m.seedsGiven === maxGiven).map(m => m.pit);
  }
  
  // Priority 3: No move can feed the opponent. Returns empty array (leads to end of game)
  return [];
}

// Simulates a move and returns the resulting board and score updates
function simulateMove(startIndex) {
  // Deep copy state
  let simBoard = [...gameState.board];
  let simScores = { ...gameState.scores };
  let player = gameState.currentPlayer;
  
  let numSeeds = simBoard[startIndex];
  simBoard[startIndex] = 0;
  
  const oppStart = (player === 'sud') ? 7 : 0;
  const oppEnd = (player === 'sud') ? 13 : 6;
  const firstOppPit = (player === 'sud') ? 7 : 0;
  
  let lastIndex = -1;
  
  if (numSeeds <= 13) {
    // Normal sow
    let curr = startIndex;
    for (let k = 0; k < numSeeds; k++) {
      curr = (curr + 1) % 14;
      simBoard[curr]++;
    }
    lastIndex = curr;
    
    // Capture check
    applyCaptures(simBoard, simScores, player, lastIndex, firstOppPit, oppStart, oppEnd);
  } else {
    // Grenier sow
    // 1. Tour complet: distribute 13 seeds to other pits
    for (let k = 1; k <= 13; k++) {
      simBoard[(startIndex + k) % 14]++;
    }
    
    // 2. Distribute rest only in opponent's camp
    let rest = numSeeds - 13;
    let oppPits = (player === 'sud') ? [7, 8, 9, 10, 11, 12, 13] : [0, 1, 2, 3, 4, 5, 6];
    
    for (let k = 0; k < rest; k++) {
      let targetIdx = oppPits[k % 7];
      
      // Last seed of the rest
      if (k === rest - 1) {
        if (targetIdx === firstOppPit) {
          // Last seed lands on first opponent protected pit -> captured alone
          simScores[player]++;
        } else {
          simBoard[targetIdx]++;
          lastIndex = targetIdx;
        }
      } else {
        simBoard[targetIdx]++;
      }
    }
    
    // Capture check if last seed landed on non-protected opponent pit
    if (lastIndex !== -1) {
      applyCaptures(simBoard, simScores, player, lastIndex, firstOppPit, oppStart, oppEnd);
    }
  }
  
  return { board: simBoard, scores: simScores };
}

// Performs capture and handles chain capture + starving verification
function applyCaptures(board, scores, player, lastIndex, firstOppPit, oppStart, oppEnd) {
  // Capture only if landing pit is in opponent's camp
  if (lastIndex < oppStart || lastIndex > oppEnd) return;
  
  // Cannot initiate capture on the protected first opponent pit
  if (lastIndex === firstOppPit) return;
  
  // Normal capture condition
  if (board[lastIndex] < 2 || board[lastIndex] > 4) return;
  
  // Build candidate capture list going backwards
  let candidates = [];
  let curr = lastIndex;
  
  // Go backwards down to the entry of opponent camp
  while (curr >= oppStart) {
    if (board[curr] >= 2 && board[curr] <= 4) {
      candidates.push(curr);
      curr--;
    } else {
      break;
    }
  }
  
  // Calculate total seeds that would be captured
  let candidateSum = 0;
  candidates.forEach(idx => {
    candidateSum += board[idx];
  });
  
  // Count total seeds currently in opponent camp
  let oppCampSum = 0;
  for (let i = oppStart; i <= oppEnd; i++) {
    oppCampSum += board[i];
  }
  
  // Famine rule check: Cannot empty opponent camp entirely
  if (candidateSum === oppCampSum) {
    // Capture is cancelled. Board is left as is.
    return;
  }
  
  // Perform capture
  scores[player] += candidateSum;
  candidates.forEach(idx => {
    board[idx] = 0;
  });
}

// --- Active Game Interaction & Turn execution ---
function handlePitClick(index) {
  initAudio();
  if (gameState.gameOver) return;
  
  // Verify it is active player's turn and pit is valid
  const player = gameState.currentPlayer;
  const isSouthCamp = (index >= 0 && index <= 6);
  const isNorthCamp = (index >= 7 && index <= 13);
  
  if (player === 'sud' && !isSouthCamp) return;
  if (player === 'nord' && !isNorthCamp) return;
  if (gameState.board[index] === 0) return;
  
  const legalMoves = getLegalMoves(player);
  if (!legalMoves.includes(index)) {
    logMessage("Coup invalide! Vous devez respecter la solidarité et nourrir l'adversaire.", "warning");
    return;
  }
  
  // Perform move with animation
  executeMoveWithAnimation(index);
}

// Perform seed animations step by step
async function executeMoveWithAnimation(startIndex) {
  gameState.gameOver = true; // Temporary lock input
  updateUI();
  
  let board = [...gameState.board];
  let player = gameState.currentPlayer;
  let numSeeds = board[startIndex];
  
  // Clear source pit
  board[startIndex] = 0;
  renderSeeds(document.getElementById(`pit-${startIndex}`), 0);
  document.getElementById(`badge-${startIndex}`).textContent = 0;
  
  const oppStart = (player === 'sud') ? 7 : 0;
  const oppEnd = (player === 'sud') ? 13 : 6;
  const firstOppPit = (player === 'sud') ? 7 : 0;
  
  let lastIndex = -1;
  let sowedPositions = []; // To trace sowed path
  
  logMessage(`${getPlayerDisplayName(player)} a joué le trou ${startIndex} (${numSeeds} graines).`);
  
  const moveLabel = (startIndex >= 7) ? `N${startIndex - 6}` : `S${startIndex + 1}`;
  if (!gameState.moves) gameState.moves = [];
  gameState.moves.push({
    player: player,
    label: moveLabel
  });
  
  if (numSeeds <= 13) {
    // Normal sow
    let curr = startIndex;
    for (let k = 0; k < numSeeds; k++) {
      curr = (curr + 1) % 14;
      board[curr]++;
      sowedPositions.push({ index: curr, seedsNow: board[curr], type: 'normal' });
    }
    lastIndex = curr;
  } else {
    // Grenier sow
    // 1. Tour complet
    for (let k = 1; k <= 13; k++) {
      let targetIdx = (startIndex + k) % 14;
      board[targetIdx]++;
      sowedPositions.push({ index: targetIdx, seedsNow: board[targetIdx], type: 'grenier-loop' });
    }
    
    // 2. Rest in opponent camp
    let rest = numSeeds - 13;
    let oppPits = (player === 'sud') ? [7, 8, 9, 10, 11, 12, 13] : [0, 1, 2, 3, 4, 5, 6];
    
    for (let k = 0; k < rest; k++) {
      let targetIdx = oppPits[k % 7];
      if (k === rest - 1) {
        if (targetIdx === firstOppPit) {
          // Last seed of grenier lands on first protected pit -> captured alone
          sowedPositions.push({ index: targetIdx, seedsNow: board[targetIdx], type: 'grenier-protected-capture' });
        } else {
          board[targetIdx]++;
          sowedPositions.push({ index: targetIdx, seedsNow: board[targetIdx], type: 'grenier-rest' });
          lastIndex = targetIdx;
        }
      } else {
        board[targetIdx]++;
        sowedPositions.push({ index: targetIdx, seedsNow: board[targetIdx], type: 'grenier-rest' });
      }
    }
  }
  
  // Run sowing animations sequentially
  const sourcePitEl = document.getElementById(`pit-${startIndex}`);
  const sourceRect = sourcePitEl.getBoundingClientRect();
  const sourceX = sourceRect.left + sourceRect.width / 2;
  const sourceY = sourceRect.top + sourceRect.height / 2;
  
  for (let step of sowedPositions) {
    await animateSeedFlight(sourceX, sourceY, step.index);
    playSeedSound();
    
    // Apply incremental update to UI for visual progress
    const targetPitEl = document.getElementById(`pit-${step.index}`);
    if (step.type === 'grenier-protected-capture') {
      // Show special capture flash
      targetPitEl.classList.add('capturing');
      gameState.scores[player]++;
      document.getElementById(`score-${player}`).textContent = gameState.scores[player];
      logMessage(`Graine de fin de grenier capturée seule sur la case protégée ${step.index}!`, "capture");
      playCaptureSound();
      
      setTimeout(() => {
        targetPitEl.classList.remove('capturing');
      }, 500);
    } else {
      renderSeeds(targetPitEl, step.seedsNow);
      document.getElementById(`badge-${step.index}`).textContent = step.seedsNow;
    }
    
    await delay(180);
  }
  
  // Apply final board state to memory
  gameState.board = board;
  
  // Calculate captures
  let captureDone = false;
  if (lastIndex !== -1 && lastIndex >= oppStart && lastIndex <= oppEnd && lastIndex !== firstOppPit) {
    if (gameState.board[lastIndex] >= 2 && gameState.board[lastIndex] <= 4) {
      // Candidate captures
      let candidates = [];
      let curr = lastIndex;
      while (curr >= oppStart) {
        if (gameState.board[curr] >= 2 && gameState.board[curr] <= 4) {
          candidates.push(curr);
          curr--;
        } else {
          break;
        }
      }
      
      let candidateSum = 0;
      candidates.forEach(idx => {
        candidateSum += gameState.board[idx];
      });
      
      let oppCampSum = 0;
      for (let i = oppStart; i <= oppEnd; i++) {
        oppCampSum += gameState.board[i];
      }
      
      // Starving check
      if (candidateSum === oppCampSum) {
        logMessage("Prise annulée : Il est interdit d'affamer l'adversaire (videz son camp).", "warning");
      } else {
        captureDone = true;
        // Perform capture
        logMessage(`${getPlayerDisplayName(player)} capture les cases [${candidates.join(', ')}] pour un total de ${candidateSum} graines !`, "capture");
        playCaptureSound();
        
        // Flash capturing pits
        candidates.forEach(idx => {
          document.getElementById(`pit-${idx}`).classList.add('capturing');
        });
        
        await delay(600);
        
        // Remove captured seeds from board and add to score
        gameState.scores[player] += candidateSum;
        candidates.forEach(idx => {
          gameState.board[idx] = 0;
          renderSeeds(document.getElementById(`pit-${idx}`), 0);
          document.getElementById(`badge-${idx}`).textContent = 0;
          document.getElementById(`pit-${idx}`).classList.remove('capturing');
        });
      }
    }
  }
  
  // Update state and turn
  gameState.gameOver = false;
  checkEndGame();
  
  if (!gameState.gameOver) {
    gameState.currentPlayer = (gameState.currentPlayer === 'sud') ? 'nord' : 'sud';
    
    // Check if next player has any legal moves. If not, end game
    const nextPlayerMoves = getLegalMoves(gameState.currentPlayer);
    if (nextPlayerMoves.length === 0) {
      logMessage(`Le joueur ${getPlayerDisplayName(gameState.currentPlayer)} ne peut effectuer aucun coup légal.`);
      endGameByNoMoves();
    }
  }
  
  saveStateToHistory();
  updateUI();
}

// Helper to delay execution (async/await)
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Animate seed flying from source coordinates to destination pit center
function animateSeedFlight(fromX, fromY, toPitIdx) {
  return new Promise(resolve => {
    const targetPitEl = document.getElementById(`pit-${toPitIdx}`);
    const targetRect = targetPitEl.getBoundingClientRect();
    const toX = targetRect.left + targetRect.width / 2;
    const toY = targetRect.top + targetRect.height / 2;
    
    const flyer = document.createElement('div');
    flyer.className = 'flying-seed';
    flyer.style.left = `${fromX - 7}px`;
    flyer.style.top = `${fromY - 7}px`;
    document.body.appendChild(flyer);
    
    // Trigger layout for transition
    flyer.offsetWidth;
    
    // Set landing coordinates
    flyer.style.transform = 'scale(1.2)';
    flyer.style.left = `${toX - 7}px`;
    flyer.style.top = `${toY - 7}px`;
    
    flyer.addEventListener('transitionend', () => {
      flyer.remove();
      resolve();
    });
  });
}

// --- End Game Evaluation ---
function checkEndGame() {
  // 1. Check if a player reached >= 40 seeds
  if (gameState.scores.sud >= 40) {
    declareWinner('sud', "Un joueur a capturé au moins 40 graines !");
    return;
  }
  if (gameState.scores.nord >= 40) {
    declareWinner('nord', "Un joueur a capturé au moins 40 graines !");
    return;
  }
  
  // 2. Check if total seeds on board is less than 10
  let totalSeedsOnBoard = gameState.board.reduce((a, b) => a + b, 0);
  if (totalSeedsOnBoard < 10) {
    performRamassage("Moins de 10 graines restent sur le plateau.");
    return;
  }
}

function endGameByNoMoves() {
  performRamassage("Un joueur n'a plus de coup jouable ou ne peut plus nourrir l'adversaire.");
}

function performRamassage(reason) {
  // Collect remaining seeds
  let sudRemaining = 0;
  for (let i = 0; i <= 6; i++) {
    sudRemaining += gameState.board[i];
    gameState.board[i] = 0;
  }
  
  let nordRemaining = 0;
  for (let i = 7; i <= 13; i++) {
    nordRemaining += gameState.board[i];
    gameState.board[i] = 0;
  }
  
  gameState.scores.sud += sudRemaining;
  gameState.scores.nord += nordRemaining;
  
  logMessage(`Ramassage final : Nord récupère ${sudRemaining} graines, Sud récupère ${nordRemaining} graines.`, "system");
  
  let winner = null;
  if (gameState.scores.sud > gameState.scores.nord) winner = 'sud';
  else if (gameState.scores.nord > gameState.scores.sud) winner = 'nord';
  
  declareWinner(winner, reason);
}

function declareWinner(winner, reason) {
  gameState.gameOver = true;
  gameState.winner = winner;
  gameState.endReason = reason;

  const winnerNameEl  = document.getElementById('winner-name');
  const labelEl       = document.getElementById('game-over-label');
  const trophyEl      = document.getElementById('game-over-trophy');
  const reasonEl      = document.getElementById('end-reason');

  const isAbandon = reason && reason.toLowerCase().includes('abandon');
  const isDraw    = !winner;

  // Label & couleur contextuelle
  if (isAbandon) {
    labelEl.textContent = 'Abandon';
    labelEl.className   = 'game-over-label abandon';
    trophyEl.className  = 'game-over-trophy abandon';
  } else if (isDraw) {
    labelEl.textContent = 'Match Nul';
    labelEl.className   = 'game-over-label draw';
    trophyEl.className  = 'game-over-trophy draw';
  } else {
    labelEl.textContent = 'Victoire';
    labelEl.className   = 'game-over-label';
    trophyEl.className  = 'game-over-trophy';
  }

  // Nom affiché
  if (winner) {
    const displayName = getPlayerDisplayName(winner);
    winnerNameEl.textContent = isAbandon
      ? `${displayName} remporte la partie`
      : `${displayName} gagne !`;
    logMessage(`PARTIE TERMINÉE : Victoire de ${displayName} !`, "system");
  } else {
    winnerNameEl.textContent = "Match Nul";
    logMessage("PARTIE TERMINÉE : Match nul !", "system");
  }

  // Raison sous le titre
  if (reasonEl) {
    if (isAbandon) {
      const loserName = getPlayerDisplayName(winner === 'sud' ? 'nord' : 'sud');
      reasonEl.textContent = `${loserName} a abandonné la partie`;
    } else {
      reasonEl.textContent = reason || '';
    }
  }

  // Scores finaux
  document.getElementById('final-score-sud').textContent  = gameState.scores.sud;
  document.getElementById('final-score-nord').textContent = gameState.scores.nord;

  setTimeout(() => {
    document.getElementById('game-over-modal').classList.add('open');
  }, 600);
}


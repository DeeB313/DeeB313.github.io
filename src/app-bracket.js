// Standings, timers, Swiss rounds, and bracket rendering.

function standings() {
  return [...players].sort((a, b) =>
    b.matchPoints - a.matchPoints || b.opponentPoints - a.opponentPoints ||
    b.opponentStrength - a.opponentStrength || a.order - b.order
  );
}

function selectSwissTab(showStandings) {
  tournament.classList.toggle(
    "clean-standings-view",
    Boolean(cloudConfigured && cloudTournamentId && showStandings)
  );
  openBracketFromStandingsButton.textContent =
    canManageTournaments() && !viewingSavedTournament ? "Manage bracket" : "View bracket";
  bracketTab.setAttribute("aria-selected", String(!showStandings));
  standingsTab.setAttribute("aria-selected", String(showStandings));
  bracketTab.tabIndex = showStandings ? -1 : 0;
  standingsTab.tabIndex = showStandings ? 0 : -1;
  bracketPanel.hidden = showStandings;
  standingsPanel.hidden = !showStandings;
}

bracketTab.addEventListener("click", () => selectSwissTab(false));
standingsTab.addEventListener("click", () => selectSwissTab(true));
openBracketFromStandingsButton.addEventListener("click", () => selectSwissTab(false));
bracketTab.addEventListener("keydown", event => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    selectSwissTab(true);
    standingsTab.focus();
  }
});
standingsTab.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    selectSwissTab(false);
    bracketTab.focus();
  }
});

function canControlTournamentTimer() {
  return !cloudConfigured || Boolean(
    signedInUser && cloudTournamentId && canManageTournaments() && !viewingSavedTournament
  );
}

function getTimerRemainingMilliseconds() {
  return Math.max(0, timerRemaining -
    (timerStartedAt === null ? 0 : Date.now() - timerStartedAt));
}

function serializeSharedTimer() {
  return {
    durationMs: Math.round(timerDuration),
    remainingMs: Math.round(Math.min(timerDuration, getTimerRemainingMilliseconds())),
    startedAt: timerStartedAt
  };
}

function applySharedTimerState(sharedTimer) {
  if (timerEditing) return;
  if (!sharedTimer) {
    if (timerSharedTournamentId !== cloudTournamentId) {
      timerDuration = 20 * 60 * 1000;
      timerRemaining = timerDuration;
      timerStartedAt = null;
    }
    timerSharedTournamentId = cloudTournamentId;
    updateTimer();
    return;
  }

  const validTimer = Number.isInteger(sharedTimer.durationMs) &&
    sharedTimer.durationMs >= 60 * 1000 && sharedTimer.durationMs <= maxTimerSeconds * 1000 &&
    Number.isInteger(sharedTimer.remainingMs) &&
    sharedTimer.remainingMs >= 0 && sharedTimer.remainingMs <= sharedTimer.durationMs &&
    (sharedTimer.startedAt === null ||
      (Number.isInteger(sharedTimer.startedAt) && sharedTimer.startedAt >= 0));
  if (!validTimer) {
    console.error("Could not apply shared timer state.", sharedTimer);
    timerSyncStatus.textContent = "The shared timer data is invalid.";
    timerSyncStatus.hidden = false;
    return;
  }

  timerSharedTournamentId = cloudTournamentId;
  timerDuration = sharedTimer.durationMs;
  timerRemaining = sharedTimer.remainingMs;
  timerStartedAt = sharedTimer.startedAt;
  timerSyncStatus.textContent = "";
  timerSyncStatus.hidden = true;
  updateTimer();
}

async function persistSharedTimer() {
  if (!cloudConfigured || !firestore || !cloudTournamentId || !canControlTournamentTimer()) return;
  const tournamentIdToUpdate = cloudTournamentId;
  timerSyncStatus.textContent = "";
  timerSyncStatus.hidden = true;
  try {
    await firestore.collection("tournaments").doc(tournamentIdToUpdate).update({
      timer: serializeSharedTimer(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("Could not share the tournament timer.", error);
    if (cloudTournamentId === tournamentIdToUpdate) {
      timerSyncStatus.textContent = "Could not share timer: " + error.message;
      timerSyncStatus.hidden = false;
    }
  }
}

function updateTimer() {
  const wasRunning = timerStartedAt !== null;
  const remaining = getTimerRemainingMilliseconds();
  const totalSeconds = Math.ceil(remaining / 1000);
  if (remaining === 0) {
    timerRemaining = 0;
    timerStartedAt = null;
    if (wasRunning) persistSharedTimer();
  }
  if (!timerEditing) timerDisplay.value = formatTimerValue(totalSeconds);
  timerToggle.textContent = timerStartedAt === null ? "Start" : "Pause";
  const canControl = canControlTournamentTimer();
  timerToggle.disabled = !canControl || timerRemaining === 0;
  timerResetButton.disabled = !canControl;
  timerDisplay.readOnly = !canControl || timerStartedAt !== null;
}

function formatTimerValue(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours
    ? [hours, minutes, seconds].map(value => String(value).padStart(2, "0")).join(":")
    : [minutes, seconds].map(value => String(value).padStart(2, "0")).join(":");
}

function parseTimerDurationSeconds(value) {
  const parts = value.trim().split(":");
  if (parts.some(part => !/^\d+$/.test(part))) return null;

  let totalSeconds;
  if (parts.length === 1) {
    totalSeconds = Number(parts[0]) * 60;
  } else if (parts.length === 2) {
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (seconds > 59) return null;
    totalSeconds = minutes * 60 + seconds;
  } else if (parts.length === 3) {
    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);
    const seconds = Number(parts[2]);
    if (minutes > 59 || seconds > 59) return null;
    totalSeconds = hours * 3600 + minutes * 60 + seconds;
  } else return null;

  return totalSeconds >= 60 && totalSeconds <= maxTimerSeconds ? totalSeconds : null;
}

function readTimerDurationSeconds() {
  const seconds = parseTimerDurationSeconds(timerDisplay.value);
  if (seconds === null) {
    timerDisplay.setCustomValidity("Enter minutes, MM:SS, or H:MM:SS (1 minute to 24 hours).");
    timerDisplay.reportValidity();
    return null;
  }
  timerDisplay.setCustomValidity("");
  return seconds;
}

function setTimerDuration(seconds) {
  timerDuration = seconds * 1000;
  timerRemaining = timerDuration;
  updateTimer();
}

function commitTimerEdit() {
  if (!timerEditing) return true;
  if (timerDisplay.value === timerEditInitialValue) {
    timerEditing = false;
    updateTimer();
    return true;
  }
  const seconds = readTimerDurationSeconds();
  if (seconds === null) return false;
  timerEditing = false;
  setTimerDuration(seconds);
  persistSharedTimer();
  return true;
}

timerDisplay.addEventListener("focus", () => {
  if (timerStartedAt !== null || !canControlTournamentTimer()) return;
  timerEditing = true;
  timerEditInitialValue = timerDisplay.value;
});
timerDisplay.addEventListener("input", () => timerDisplay.setCustomValidity(""));
timerDisplay.addEventListener("change", commitTimerEdit);
timerDisplay.addEventListener("blur", commitTimerEdit);
timerDisplay.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    timerDisplay.blur();
  } else if (event.key === "Escape") {
    timerDisplay.value = timerEditInitialValue;
    timerDisplay.setCustomValidity("");
    timerEditing = false;
    timerDisplay.blur();
    updateTimer();
  }
});

timerToggle.addEventListener("click", () => {
  if (timerStartedAt === null) {
    if (timerEditing && !commitTimerEdit()) return;
    if (timerRemaining > 0) timerStartedAt = Date.now();
  } else {
    timerRemaining = getTimerRemainingMilliseconds();
    timerStartedAt = null;
  }
  updateTimer();
  persistSharedTimer();
});

timerResetButton.addEventListener("click", () => {
  timerEditing = false;
  timerDisplay.setCustomValidity("");
  timerRemaining = timerDuration;
  timerStartedAt = null;
  updateTimer();
  persistSharedTimer();
});

themeToggle.addEventListener("click", () => {
  const isDark = document.body.classList.toggle("dark-theme");
  themeToggle.textContent = isDark ? "☀" : "☾";
  themeToggle.setAttribute("aria-label", "Switch to " + (isDark ? "light" : "dark") + " mode");
});

updateTimer();
window.setInterval(updateTimer, 1000);

function makeRound(orderedPlayers, previousPairs, number, isCut) {
  const remaining = [...orderedPlayers];
  let bye = null;
  if (remaining.length % 2 === 1) {
    bye = isCut
      ? remaining[Math.floor(remaining.length / 2)]
      : [...remaining].reverse().find(player => !player.hadBye) || remaining[remaining.length - 1];
    remaining.splice(remaining.indexOf(bye), 1);
  }

  if (isCut) {
    const matches = [];
    for (let index = 0; index < remaining.length / 2; index += 1) {
      matches.push({
        player1: remaining[index],
        player2: remaining[remaining.length - 1 - index],
        result: null,
        score: null
      });
    }
    if (bye) matches.push({ player1: bye, player2: null, result: "bye" });
    return { number, matches, isCut };
  }

  const half = remaining.length / 2;
  const upper = remaining.slice(0, half);
  const lower = remaining.slice(half);
  const assigned = new Array(upper.length);
  const usedLower = new Set();

  function assign(index, allowRematches) {
    if (index === upper.length) return true;
    const candidates = lower
      .map((player, candidateIndex) => ({ player, candidateIndex }))
      .filter(({ candidateIndex }) => !usedLower.has(candidateIndex))
      .sort((a, b) => a.candidateIndex - b.candidateIndex);

    for (const { player, candidateIndex } of candidates) {
      const hasPlayed = previousPairs.has(pairKey(upper[index].id, player.id));
      if (hasPlayed && !allowRematches) continue;
      usedLower.add(candidateIndex);
      assigned[index] = player;
      if (assign(index + 1, allowRematches)) return true;
      usedLower.delete(candidateIndex);
    }
    return false;
  }

  if (!assign(0, false) && !assign(0, true)) {
    throw new Error("Unable to create pairings for this round.");
  }

  const matches = upper.map((player, index) => ({
    player1: player,
    player2: assigned[index],
    result: null,
    score: null
  }));
  if (bye) matches.push({ player1: bye, player2: null, result: "bye" });
  return { number, matches, isCut };
}

function pairKey(firstId, secondId) {
  return [firstId, secondId].sort((a, b) => a - b).join(":");
}

function previousSwissPairs() {
  const pairs = new Set();
  for (const round of swissRounds) {
    for (const match of round.matches) {
      if (match.player2) pairs.add(pairKey(match.player1.id, match.player2.id));
    }
  }
  return pairs;
}

function refreshStandings() {
  for (const player of players) {
    player.wins = 0;
    player.losses = 0;
    player.draws = 0;
    player.matchPoints = 0;
    player.hadBye = false;
    player.opponents = [];
  }
  for (const round of swissRounds) {
    for (const match of round.matches) {
      if (!match.player2) {
        match.player1.wins += 1;
        match.player1.matchPoints += 3;
        match.player1.hadBye = true;
      } else if (match.result) {
        match.player1.opponents.push(match.player2.id);
        match.player2.opponents.push(match.player1.id);
        if (match.result === "draw") {
          match.player1.draws += 1;
          match.player2.draws += 1;
          match.player1.matchPoints += 1;
          match.player2.matchPoints += 1;
        } else if (match.result === "player1") {
          match.player1.wins += 1;
          match.player2.losses += 1;
          match.player1.matchPoints += 3;
        } else if (match.result === "player2") {
          match.player2.wins += 1;
          match.player1.losses += 1;
          match.player2.matchPoints += 3;
        }
      }
    }
  }

  const playersById = new Map(players.map(player => [player.id, player]));
  for (const player of players) {
    let opponentPoints = 0;
    let opponentWinRates = 0;
    for (const opponentId of player.opponents) {
      const opponent = playersById.get(opponentId);
      if (!opponent) continue;
      opponentPoints += opponent.matchPoints;
      const played = opponent.wins + opponent.losses + opponent.draws;
      if (played) opponentWinRates += (opponent.wins + opponent.draws * .5) / played;
    }
    player.opponentPoints = opponentPoints;
    player.opponentStrength = player.opponents.length
      ? opponentWinRates / player.opponents.length
      : 0;
  }
}

function renderStandings() {
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>#</th><th>Player</th><th>Record</th><th>MP</th><th>Opponent points</th><th>Opponent strength</th></tr></thead>";
  const body = document.createElement("tbody");
  standings().forEach((player, index) => {
    const row = document.createElement("tr");
    const values = [
      String(index + 1),
      player.name,
      player.wins + "-" + player.losses + "-" + player.draws,
      String(player.matchPoints),
      String(player.opponentPoints),
      Math.round(player.opponentStrength * 100) + "%"
    ];
    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    });
    body.append(row);
  });
  table.append(body);
  standingsElement.replaceChildren(table);
  const currentRound = swissRounds[swissRounds.length - 1];
  if (!currentRound) standingsRound.textContent = "Before round 1";
  else {
    const complete = currentRound.matches.every(match => !match.player2 || match.result);
    standingsRound.textContent = complete
      ? "After round " + currentRound.number
      : "Round " + currentRound.number + " in progress";
  }
}

function playerOutcome(match, player, isCut) {
  if (!match.player2) return "winner";
  if (!match.result) return "";
  if (match.result === "draw") {
    if (!isCut || match.advancingPlayerId === null || match.advancingPlayerId === undefined) return "draw";
    return match.advancingPlayerId === player.id ? "winner" : "loser";
  }
  const winner = match.result === "player1" ? match.player1 : match.player2;
  return winner.id === player.id ? "winner" : "loser";
}

function matchWinner(match) {
  if (!match.player2) return match.player1;
  if (match.result === "draw") {
    return [match.player1, match.player2].find(player => player.id === match.advancingPlayerId) || null;
  }
  return match.result === "player1" ? match.player1 : match.result === "player2" ? match.player2 : null;
}

function createPlayerSlot(player, match, position, isCut, editable) {
  const slot = document.createElement("div");
  slot.className = "player-slot";
  if (signedInUser && player.uid === signedInUser.uid) slot.classList.add("is-current-user");
  slot.dataset.playerId = String(player.id);
  const outcome = playerOutcome(match, player, isCut);
  if (outcome) slot.classList.add("is-" + outcome);

  const name = document.createElement("span");
  name.className = "player-name";
  const nameLabel = document.createElement("span");
  nameLabel.className = "player-name-label";
  nameLabel.textContent = player.name;
  const photoURL = player.photoURL || (
    signedInUser && player.uid === signedInUser.uid && signedInProfile
      ? signedInProfile.photoURL
      : null
  );
  if (player.uid || photoURL) {
    const avatar = document.createElement("img");
    avatar.className = "player-avatar";
    avatar.setAttribute("aria-hidden", "true");
    setProfileImage(avatar, photoURL, "");
    name.append(avatar);
  }
  name.append(nameLabel);
  slot.append(name);

  const scoreKey = position === 0 ? "player1" : "player2";
  if (editable) {
    const scoreInput = document.createElement("input");
    scoreInput.className = "game-score";
    scoreInput.type = "number";
    scoreInput.min = "0";
    scoreInput.max = "2";
    scoreInput.step = "1";
    scoreInput.inputMode = "numeric";
    scoreInput.setAttribute("aria-label", "Games won by " + player.name);
    scoreInput.dataset.scoreKey = scoreKey;
    scoreInput.value = match.scoreDraft && match.scoreDraft[scoreKey] !== undefined
      ? match.scoreDraft[scoreKey]
      : match.score ? String(match.score[scoreKey]) : "";
    slot.append(scoreInput);
  } else if (match.score) {
    const score = document.createElement("span");
    score.className = "score-value";
    score.textContent = String(match.score[scoreKey]);
    slot.append(score);
  }
  return slot;
}

function validBo3Score(score1, score2) {
  return Number.isInteger(score1) && Number.isInteger(score2) &&
    score1 >= 0 && score1 <= 2 && score2 >= 0 && score2 <= 2 &&
    score1 + score2 <= 3;
}

function readScoreInputs(card) {
  const inputs = Array.from(card.querySelectorAll(".game-score"));
  if (inputs.length !== 2) return null;
  const values = inputs.map(input => input.value.trim());
  if (values.some(value => value === "")) return null;
  const score1 = Number(values[0]);
  const score2 = Number(values[1]);
  if (!validBo3Score(score1, score2)) return null;
  return { player1: score1, player2: score2 };
}

function roundScoresReady(round, bracket, isCut) {
  const currentColumn = bracket.querySelector(".round-column:last-child");
  return round.matches.every((match, matchIndex) => {
    if (!match.player2) return true;
    const card = currentColumn &&
      currentColumn.querySelector('.match-card[data-match-index="' + matchIndex + '"]');
    const score = card && readScoreInputs(card);
    if (!score) return false;
    return !isCut || score.player1 !== score.player2 ||
      match.advancingPlayerId === match.player1.id || match.advancingPlayerId === match.player2.id;
  });
}

function commitRoundScores(round, bracket, isCut) {
  const currentColumn = bracket.querySelector(".round-column:last-child");
  const pendingScores = [];
  let valid = true;
  round.matches.forEach((match, matchIndex) => {
    if (!match.player2) return;
    const card = currentColumn &&
      currentColumn.querySelector('.match-card[data-match-index="' + matchIndex + '"]');
    const error = card && card.querySelector(".score-error");
    const score = card && readScoreInputs(card);
    if (!score) {
      if (error) {
        error.hidden = false;
        error.textContent = "Enter a possible BO3 score (0–2 games per player, 3 games max).";
      }
      valid = false;
      return;
    }
    if (isCut && score.player1 === score.player2 &&
      match.advancingPlayerId !== match.player1.id && match.advancingPlayerId !== match.player2.id) {
      if (error) {
        error.hidden = false;
        error.textContent = "Choose who advances for this tied match.";
      }
      valid = false;
      return;
    }
    if (error) error.hidden = true;
    pendingScores.push({ match, score });
  });
  if (!valid) return false;

  pendingScores.forEach(({ match, score }) => {
    match.score = score;
    match.scoreDraft = null;
    match.result = score.player1 === score.player2
      ? "draw"
      : score.player1 > score.player2 ? "player1" : "player2";
    if (score.player1 !== score.player2) match.advancingPlayerId = null;
  });
  return true;
}

function updateTiePrompt(match, card) {
  const tiePrompt = card.querySelector(".tie-prompt");
  if (!tiePrompt) return;
  const score = readScoreInputs(card);
  const isTie = Boolean(score && score.player1 === score.player2);
  tiePrompt.hidden = !isTie;
  if (!isTie) return;
  const selected = match.advancingPlayerId;
  tiePrompt.querySelector("p").textContent = selected === null || selected === undefined
    ? "Tied on time — choose who advances"
    : "Advancing player selected";
  tiePrompt.querySelectorAll(".advance-button").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.playerId === String(selected)));
  });
}

function updateScoreDraft(match, input, card, isCut) {
  match.scoreDraft = match.scoreDraft || {};
  match.scoreDraft[input.dataset.scoreKey] = input.value;
  if (isCut) {
    match.advancingPlayerId = null;
    updateTiePrompt(match, card);
    updateCutControls();
  } else {
    updateSwissControls();
  }
  const error = card.querySelector(".score-error");
  if (error) error.hidden = true;
}

function renderBracket(rounds, bracket, isCut) {
  bracket.replaceChildren();
  const linkLayer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  linkLayer.classList.add("bracket-links");
  linkLayer.setAttribute("aria-hidden", "true");
  bracket.append(linkLayer);

  rounds.forEach((round, roundIndex) => {
    const isCurrent = !viewingSavedTournament && roundIndex === rounds.length - 1;
    const completedCutRound = isCut && round.matches.every(match =>
      !match.player2 || (match.result && (match.result !== "draw" || match.advancingPlayerId !== null))
    );
    const championDecided = completedCutRound && round.matches.length === 1;
    const column = document.createElement("section");
    column.className = "round-column" + (isCurrent ? " is-current-round" : " is-previous-round");
    column.dataset.roundIndex = String(roundIndex);

    const heading = document.createElement("div");
    heading.className = "round-heading" + (isCurrent ? " current" : "");
    const title = document.createElement("span");
    title.textContent = "Round " + round.number;
    heading.append(title);
    const badge = document.createElement("span");
    badge.className = "round-badge";
    badge.textContent = isCurrent ? "NOW" : "DONE";
    heading.append(badge);
    column.append(heading);

    const matches = document.createElement("div");
    matches.className = "round-matches";
    matches.style.gridTemplateColumns = "196px";
    column.style.width = "196px";
    round.matches.forEach((match, matchIndex) => {
      const editable = canManageTournaments() && isCurrent &&
        (isCut ? !championDecided : !finalized) && Boolean(match.player2);
      const card = document.createElement("div");
      card.className = "match-card" + (editable ? " current-match" : "");
      card.dataset.matchIndex = String(matchIndex);
      card.append(createPlayerSlot(match.player1, match, 0, isCut, editable));
      if (match.player2) {
        card.append(createPlayerSlot(match.player2, match, 1, isCut, editable));
      } else {
        const bye = document.createElement("span");
        bye.className = "bye-badge";
        bye.textContent = "BYE";
        card.append(bye);
      }
      if (editable) {
        const error = document.createElement("p");
        error.className = "score-error";
        error.hidden = true;
        card.append(error);
        if (isCut) {
          const tiePrompt = document.createElement("div");
          tiePrompt.className = "tie-prompt";
          tiePrompt.hidden = true;
          const prompt = document.createElement("p");
          tiePrompt.append(prompt);
          [match.player1, match.player2].forEach(player => {
            const advance = document.createElement("button");
            advance.type = "button";
            advance.className = "advance-button";
            advance.textContent = player.name;
            advance.dataset.playerId = String(player.id);
            advance.addEventListener("click", () => {
              match.advancingPlayerId = player.id;
              updateTiePrompt(match, card);
              updateCutControls();
            });
            tiePrompt.append(advance);
          });
          card.append(tiePrompt);
          updateTiePrompt(match, card);
        }
        card.querySelectorAll(".game-score").forEach(input => {
          input.addEventListener("input", () => updateScoreDraft(match, input, card, isCut));
        });
      }
      matches.append(card);
    });
    column.append(matches);
    bracket.append(column);
  });

  drawBracketLinks(bracket, rounds, linkLayer);
}

function drawBracketLinks(bracket, rounds, linkLayer) {
  linkLayer.replaceChildren();
  const bounds = bracket.getBoundingClientRect();
  const width = Math.max(bracket.scrollWidth, bounds.width);
  const height = Math.max(bracket.scrollHeight, bounds.height);
  linkLayer.setAttribute("viewBox", "0 0 " + width + " " + height);
  linkLayer.setAttribute("width", String(width));
  linkLayer.setAttribute("height", String(height));

  for (let roundIndex = 0; roundIndex < rounds.length - 1; roundIndex += 1) {
    const sourceColumn = bracket.querySelector('[data-round-index="' + roundIndex + '"]');
    const targetColumn = bracket.querySelector('[data-round-index="' + (roundIndex + 1) + '"]');
    rounds[roundIndex].matches.forEach((match, matchIndex) => {
      const winner = matchWinner(match);
      if (!winner) return;
      const sourceCard = sourceColumn.querySelector('[data-match-index="' + matchIndex + '"]');
      const source = Array.from(sourceCard.querySelectorAll(".player-slot"))
        .find(slot => Number(slot.dataset.playerId) === winner.id);
      const target = Array.from(targetColumn.querySelectorAll(".player-slot"))
        .find(slot => Number(slot.dataset.playerId) === winner.id);
      if (!source || !target) return;

      const sourceBounds = source.getBoundingClientRect();
      const targetBounds = target.getBoundingClientRect();
      const x1 = sourceBounds.right - bounds.left;
      const y1 = sourceBounds.top + sourceBounds.height / 2 - bounds.top;
      const x2 = targetBounds.left - bounds.left;
      const y2 = targetBounds.top + targetBounds.height / 2 - bounds.top;
      const curve = Math.max(20, (x2 - x1) * .45);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.classList.add("bracket-link", "is-winner");
      path.setAttribute("d", "M " + x1 + " " + y1 + " C " +
        (x1 + curve) + " " + y1 + ", " + (x2 - curve) + " " + y2 + ", " + x2 + " " + y2);
      linkLayer.append(path);
      [x1, x2].forEach((x, index) => {
        const endpoint = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        endpoint.classList.add("bracket-link-dot", "is-winner");
        endpoint.setAttribute("cx", String(x));
        endpoint.setAttribute("cy", String(index === 0 ? y1 : y2));
        endpoint.setAttribute("r", "3");
        linkLayer.append(endpoint);
      });
    });
  }
}

function xmlText(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  })[character]);
}

function bracketSvgMarkup() {
  const allRounds = [
    ...swissRounds.map(round => ({ round, isCut: false })),
    ...cutRounds.map(round => ({ round, isCut: true }))
  ];
  const roundWidth = 210;
  const columnGap = 72;
  const cardHeight = 64;
  const cardGap = 22;
  const firstCardY = 92;
  const margin = 24;
  const maxMatches = Math.max(...allRounds.map(item => item.round.matches.length));
  const cardAreaHeight = maxMatches * cardHeight + (maxMatches - 1) * cardGap;
  const width = margin * 2 + allRounds.length * roundWidth + (allRounds.length - 1) * columnGap;
  const height = firstCardY + cardAreaHeight + 24;
  const dark = document.body.classList.contains("dark-theme");
  const colors = dark
    ? {
      background: "#0e1522", text: "#e4eaf5", muted: "#a0aec3", neutral: "#1b2940",
      border: "#334159", winner: "#153a30", winnerText: "#a8e8c5",
      loser: "#202b3d", loserText: "#929db0", draw: "#382f1a", drawText: "#f0cb78",
      winLine: "#63c38e"
    }
    : {
      background: "#f1f4fa", text: "#182238", muted: "#65728a", neutral: "#ffffff",
      border: "#dce3ef", winner: "#eaf7f0", winnerText: "#146b4a",
      loser: "#f7f8fb", loserText: "#929bad", draw: "#fff7e2", drawText: "#8a6413",
      winLine: "#52a67e"
    };
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${colors.background}"/>`,
    `<text x="${margin}" y="35" fill="${colors.text}" font-family="system-ui,sans-serif" font-size="21" font-weight="750">Tournament bracket</text>`
  ];
  const layouts = allRounds.map((item, index) => {
    const x = margin + index * (roundWidth + columnGap);
    const matchHeight = item.round.matches.length * cardHeight +
      (item.round.matches.length - 1) * cardGap;
    const startY = firstCardY + (cardAreaHeight - matchHeight) / 2;
    const slots = new Map();
    const isCurrent = !viewingSavedTournament && (item.isCut
      ? index === allRounds.length - 1
      : cutRounds.length === 0 && index === swissRounds.length - 1);
    const label = (item.isCut ? "TOP CUT" : "SWISS") + " · ROUND " + item.round.number;
    parts.push(`<text x="${x}" y="72" fill="${isCurrent ? (dark ? "#b5c7ff" : "#3156c6") : colors.muted}" font-family="system-ui,sans-serif" font-size="12" font-weight="750">${label}${isCurrent ? " · NOW" : ""}</text>`);
    item.round.matches.forEach((match, matchIndex) => {
      const y = startY + matchIndex * (cardHeight + cardGap);
      const playersInMatch = [match.player1, match.player2].filter(Boolean);
      playersInMatch.forEach((player, position) => {
        slots.set(player.id, {
          left: x,
          right: x + roundWidth,
          y: y + (position === 0 ? 17 : 47)
        });
      });
    });
    return { ...item, x, startY, slots };
  });

  for (let roundIndex = 0; roundIndex < layouts.length - 1; roundIndex += 1) {
    const source = layouts[roundIndex];
    const target = layouts[roundIndex + 1];
    if (source.isCut !== target.isCut) continue;
    source.round.matches.forEach(match => {
      const winner = matchWinner(match);
      if (!winner) return;
      const from = source.slots.get(winner.id);
      const to = target.slots.get(winner.id);
      if (!from || !to) return;
      const curve = Math.max(20, (to.left - from.right) * .45);
      parts.push(`<path d="M ${from.right} ${from.y} C ${from.right + curve} ${from.y}, ${to.left - curve} ${to.y}, ${to.left} ${to.y}" fill="none" stroke="${colors.winLine}" stroke-width="3" stroke-linecap="round"/>`);
      parts.push(`<circle cx="${from.right}" cy="${from.y}" r="3" fill="${colors.winLine}"/><circle cx="${to.left}" cy="${to.y}" r="3" fill="${colors.winLine}"/>`);
    });
  }

  layouts.forEach(layout => {
    layout.round.matches.forEach((match, matchIndex) => {
      const y = layout.startY + matchIndex * (cardHeight + cardGap);
      parts.push(`<rect x="${layout.x}" y="${y}" width="${roundWidth}" height="${cardHeight}" rx="9" fill="${colors.neutral}" stroke="${colors.border}"/>`);
      [match.player1, match.player2].forEach((player, position) => {
        const rowY = y + 2 + position * 30;
        const rowHeight = 29;
        if (!player) {
          parts.push(`<text x="${layout.x + 12}" y="${rowY + 19}" fill="${colors.muted}" font-family="system-ui,sans-serif" font-size="11" font-weight="750">BYE</text>`);
          return;
        }
        const outcome = playerOutcome(match, player, layout.isCut);
        const fill = outcome === "winner" ? colors.winner :
          outcome === "loser" ? colors.loser :
            outcome === "draw" ? colors.draw : colors.neutral;
        const text = outcome === "winner" ? colors.winnerText :
          outcome === "loser" ? colors.loserText :
            outcome === "draw" ? colors.drawText : colors.text;
        parts.push(`<rect x="${layout.x + 1}" y="${rowY}" width="${roundWidth - 2}" height="${rowHeight}" fill="${fill}"/>`);
        const name = player.name.length > 23 ? player.name.slice(0, 20) + "…" : player.name;
        const scoreKey = position === 0 ? "player1" : "player2";
        const score = match.score ? match.score[scoreKey] : "";
        parts.push(`<text x="${layout.x + 11}" y="${rowY + 19}" fill="${text}" font-family="system-ui,sans-serif" font-size="12" font-weight="650">${xmlText(name)}</text>`);
        if (score !== "") {
          parts.push(`<text x="${layout.x + roundWidth - 11}" y="${rowY + 19}" fill="${text}" font-family="system-ui,sans-serif" font-size="12" font-weight="750" text-anchor="end">${score}</text>`);
        }
      });
    });
  });
  parts.push("</svg>");
  return { markup: parts.join(""), width, height };
}

async function createBracketImage() {
  const { markup, width, height } = bracketSvgMarkup();
  const svgUrl = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The browser could not render the bracket image."));
      image.src = svgUrl;
    });
    const scale = Math.min(2, 4096 / width, 4096 / height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare the bracket image canvas.");
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The browser could not create the bracket image.");
    return blob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function closeBracketPreview() {
  previewModal.hidden = true;
  previewImage.removeAttribute("src");
  if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
  previewImageUrl = null;
  bracketImageBlob = null;
  previewButton.focus();
}

previewButton.addEventListener("click", async () => {
  previewButton.disabled = true;
  previewModal.hidden = false;
  previewStatus.textContent = "Creating a preview of all tournament rounds…";
  copyImageButton.disabled = true;
  try {
    bracketImageBlob = await createBracketImage();
    previewImageUrl = URL.createObjectURL(bracketImageBlob);
    previewImage.src = previewImageUrl;
    previewStatus.textContent = "Preview ready. Copy it to paste into another app.";
    copyImageButton.disabled = false;
    document.querySelector("#close-preview-button").focus();
  } catch (error) {
    console.error("Could not create bracket image.", error);
    previewStatus.textContent = "Could not create the bracket image: " + error.message;
  } finally {
    previewButton.disabled = false;
  }
});

copyImageButton.addEventListener("click", async () => {
  if (!bracketImageBlob) {
    previewStatus.textContent = "Create the preview before copying it.";
    return;
  }
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    previewStatus.textContent = "Clipboard image copying is unavailable here. Right-click the preview and choose Copy image.";
    return;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": bracketImageBlob })]);
    previewStatus.textContent = "Bracket image copied. Paste it wherever you need.";
  } catch (error) {
    console.error("Could not copy bracket image to the clipboard.", error);
    previewStatus.textContent = "Could not copy the image: " + error.message +
      ". You can still right-click the preview and choose Copy image.";
  }
});

document.querySelector("#close-preview-button").addEventListener("click", closeBracketPreview);
previewModal.addEventListener("click", event => {
  if (event.target === previewModal) closeBracketPreview();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !previewModal.hidden) closeBracketPreview();
});

function renderSwissBracket() {
  renderBracket(swissRounds, swissBracket, false);
  renderStandings();
  const round = swissRounds[swissRounds.length - 1];
  const complete = currentRoundComplete();
  swissCurrent.textContent = "Round " + round.number + " · " +
    (finalized ? "Finalized" : complete ? "Complete" : "In progress");
  updateSwissControls();
}

function currentRoundComplete() {
  return swissRounds[swissRounds.length - 1].matches.every(match =>
    !match.player2 || match.result !== null
  );
}

function updateSwissControls() {
  const round = swissRounds[swissRounds.length - 1];
  const ready = roundScoresReady(round, swissBracket, false);
  const canEdit = canManageTournaments() && !viewingSavedTournament;
  undoRoundButton.hidden = !canEdit || finalized || swissRounds.length < 2;
  nextRoundButton.hidden = !canEdit || finalized;
  nextRoundButton.disabled = !ready;
  finalizeButton.hidden = !canEdit || finalized;
  finalizeButton.disabled = !ready;
  swissStatus.textContent = !canEdit
    ? "Read-only live standings."
    : finalized ? "Tournament finalized." : ready ? "Round ready." : "";
}

function cutRoundComplete(round) {
  return round.matches.every(match =>
    !match.player2 || (match.result && (match.result !== "draw" ||
      (match.advancingPlayerId !== null && match.advancingPlayerId !== undefined)))
  );
}

function updateCutControls() {
  const button = cutActions.querySelector('[data-action="advance-cut-round"]');
  if (!button || !cutRounds.length) return;
  button.hidden = !canManageTournaments() || viewingSavedTournament;
  button.disabled = !roundScoresReady(cutRounds[cutRounds.length - 1], cutBracket, true);
}

function renderCut() {
  renderBracket(cutRounds, cutBracket, true);
  const lastRound = cutRounds[cutRounds.length - 1];
  const complete = cutRoundComplete(lastRound);
  const isChampion = complete && lastRound.matches.length === 1;
  cutCurrent.textContent = "Round " + lastRound.number + " · " +
    (isChampion ? "Champion decided" : complete ? "Complete" : "In progress");
  cutActions.replaceChildren();
  championElement.hidden = !isChampion;
  championElement.textContent = "";
  if (isChampion) {
    const finalMatch = lastRound.matches[0];
    const champion = matchWinner(finalMatch);
    if (champion) {
      championElement.textContent = "Champion: " + champion.name;
      if (!cloudConfigured && !viewingSavedTournament && !tournamentSaved) saveCompletedTournament();
    }
  } else if (canManageTournaments() && !viewingSavedTournament) {
    const button = document.createElement("button");
    button.textContent = lastRound.matches.length === 1
      ? "Finalize tournament"
      : "Next top-cut round";
    button.dataset.action = "advance-cut-round";
    button.disabled = !roundScoresReady(lastRound, cutBracket, true);
    button.addEventListener("click", () => {
      if (!commitRoundScores(lastRound, cutBracket, true)) {
        updateCutControls();
        return;
      }
      if (!cutRoundComplete(lastRound)) {
        renderCut();
        return;
      }
      if (lastRound.matches.length > 1) {
        const winners = lastRound.matches.map(matchWinner).sort((a, b) => a.seed - b.seed);
        cutRounds.push(makeRound(winners, new Set(), lastRound.number + 1, true));
      }
      renderCut();
      cloudTournamentCompleted = lastRound.matches.length === 1;
      persistCloudTournament(cloudTournamentCompleted ? "completed" : "active");
    });
    cutActions.append(button);
  }
}

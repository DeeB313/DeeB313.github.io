// Tournament records, local history, and application startup.

function makeTournamentId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function serializeRounds(rounds) {
  return rounds.map(round => ({
    number: round.number,
    matches: round.matches.map(match => ({
      player1Id: match.player1.id,
      player2Id: match.player2 ? match.player2.id : null,
      result: match.result,
      score: match.score ? { ...match.score } : null,
      advancingPlayerId: match.advancingPlayerId === undefined ? null : match.advancingPlayerId
    }))
  }));
}

function buildTournamentRecord() {
  const cutSeeds = new Map();
  cutRounds.forEach(round => {
    round.matches.forEach(match => {
      [match.player1, match.player2].filter(Boolean).forEach(player => {
        if (Number.isInteger(player.seed)) cutSeeds.set(player.id, player.seed);
      });
    });
  });
  return {
    version: 1,
    id: tournamentId,
    name: tournamentName,
    date: tournamentDate,
    location: tournamentLocation,
    game: tournamentGame,
    finalized,
    completedAt: new Date().toISOString(),
    players: players.map(player => ({
      id: player.id,
      name: player.name,
      uid: player.uid || null,
      photoURL: player.photoURL || null,
      order: player.order,
      wins: player.wins,
      losses: player.losses,
      draws: player.draws,
      matchPoints: player.matchPoints,
      opponentPoints: player.opponentPoints,
      opponentStrength: player.opponentStrength,
      opponents: [...player.opponents],
      hadBye: player.hadBye
    })),
    cutSeeds: [...cutSeeds].map(([id, seed]) => ({ id, seed })),
    swissRounds: serializeRounds(swissRounds),
    cutRounds: serializeRounds(cutRounds)
  };
}

function selectIntroTab(showPastEvents) {
  newEventTab.setAttribute("aria-selected", String(!showPastEvents));
  pastEventsTab.setAttribute("aria-selected", String(showPastEvents));
  newEventTab.tabIndex = showPastEvents ? -1 : 0;
  pastEventsTab.tabIndex = showPastEvents ? 0 : -1;
  newEventPanel.hidden = cloudConfigured || showPastEvents;
  pastEventsPanel.hidden = cloudConfigured || !showPastEvents;
  if (!cloudConfigured && showPastEvents && resultsDirectoryHandle) refreshPastEvents();
}

newEventTab.addEventListener("click", () => selectIntroTab(false));
pastEventsTab.addEventListener("click", () => selectIntroTab(true));
newEventTab.addEventListener("keydown", event => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    selectIntroTab(true);
    pastEventsTab.focus();
  }
});
pastEventsTab.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    selectIntroTab(false);
    newEventTab.focus();
  }
});

function openDirectoryDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(directoryDatabaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(directoryObjectStoreName)) {
        request.result.createObjectStore(directoryObjectStoreName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open browser storage."));
  });
}

async function readStoredDirectoryHandle() {
  const database = await openDirectoryDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(directoryObjectStoreName, "readonly");
      const request = transaction.objectStore(directoryObjectStoreName).get(directoryHandleKey);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read the saved folder setting."));
      transaction.onabort = () => reject(transaction.error || new Error("Could not read the saved folder setting."));
    });
  } finally {
    database.close();
  }
}

async function storeDirectoryHandle(handle) {
  const database = await openDirectoryDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(directoryObjectStoreName, "readwrite");
      transaction.objectStore(directoryObjectStoreName).put(handle, directoryHandleKey);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("Could not remember the selected folder."));
      transaction.onabort = () => reject(transaction.error || new Error("Could not remember the selected folder."));
    });
  } finally {
    database.close();
  }
}

function setResultsFolderStatus(message, isError) {
  resultsFolderStatus.textContent = message;
  resultsFolderStatus.classList.toggle("error", Boolean(isError));
}

function createPastEventCard(fileName, record) {
  const restored = restoreTournamentRecord(record);
  const finalRound = restored.cutRounds[restored.cutRounds.length - 1];
  const champion = matchWinner(finalRound.matches[0]);
  if (!champion) throw new Error("The event file does not identify a champion.");
  const card = document.createElement("article");
  card.className = "past-event-card";
  const title = document.createElement("h3");
  title.textContent = record.name;
  card.append(title);
  [
    "Date: " + record.date,
    "Players: " + record.players.length,
    "Winner: " + champion.name,
    "Rounds: " + record.swissRounds.length + " Swiss · " + record.cutRounds.length + " top cut"
  ].forEach(text => {
    const detail = document.createElement("p");
    detail.textContent = text;
    card.append(detail);
  });
  const viewButton = document.createElement("button");
  viewButton.type = "button";
  viewButton.textContent = "View matchups";
  viewButton.addEventListener("click", () => viewSavedTournamentRecord(record));
  card.append(viewButton);
  card.dataset.fileName = fileName;
  return card;
}

function createInvalidEventCard(fileName, error) {
  const card = document.createElement("article");
  card.className = "past-event-card past-event-error";
  const title = document.createElement("h3");
  title.textContent = fileName;
  card.append(title);
  const message = document.createElement("p");
  message.textContent = "Could not read this JSON file: " + error.message;
  card.append(message);
  return card;
}

async function refreshPastEvents() {
  pastEventCards.replaceChildren();
  if (!resultsDirectoryHandle) {
    historyStatus.textContent = "Choose an app folder to view saved events.";
    return;
  }
  let jsonFiles = [];
  try {
    for await (const [fileName, handle] of resultsDirectoryHandle.entries()) {
      if (handle.kind === "file" && fileName.toLocaleLowerCase().endsWith(".json")) {
        jsonFiles.push({ fileName, handle });
      }
    }
  } catch (error) {
    console.error("Could not list tournament result files.", error);
    historyStatus.textContent = "Could not list result files: " + error.message;
    return;
  }
  jsonFiles.sort((first, second) => second.fileName.localeCompare(first.fileName));
  for (const item of jsonFiles) {
    try {
      const file = await item.handle.getFile();
      const record = JSON.parse(await file.text());
      pastEventCards.append(createPastEventCard(item.fileName, record));
    } catch (error) {
      console.error("Could not read tournament result file " + item.fileName + ".", error);
      pastEventCards.append(createInvalidEventCard(item.fileName, error));
    }
  }
  historyStatus.textContent = jsonFiles.length
    ? jsonFiles.length + " JSON result file" + (jsonFiles.length === 1 ? "" : "s") + " found."
    : "No tournament JSON files in this folder yet.";
}

async function initializeResultsFolder() {
  if (typeof window.showDirectoryPicker !== "function") {
    setResultsFolderStatus("Folder access requires a browser that supports the File System Access API.", true);
    historyStatus.textContent = "Use Chrome or Edge to save and browse result files.";
    return;
  }
  try {
    resultsDirectoryHandle = await readStoredDirectoryHandle();
    if (!resultsDirectoryHandle) {
      setResultsFolderStatus("Choose an app folder to save results.", false);
      historyStatus.textContent = "Choose an app folder to view saved events.";
      return;
    }
    const permission = await resultsDirectoryHandle.queryPermission({ mode: "readwrite" });
    if (permission === "granted") {
      setResultsFolderStatus("Connected to folder: " + resultsDirectoryHandle.name, false);
      await refreshPastEvents();
    } else {
      setResultsFolderStatus("The saved folder needs permission again. Choose or reconnect it to continue.", false);
      historyStatus.textContent = "Reconnect the saved folder to see events.";
    }
  } catch (error) {
    console.error("Could not restore the results folder.", error);
    setResultsFolderStatus("Could not restore the results folder: " + error.message, true);
  }
}

async function chooseResultsFolder() {
  if (typeof window.showDirectoryPicker !== "function") {
    setResultsFolderStatus("Folder access requires a browser that supports the File System Access API.", true);
    return;
  }
  try {
    const appFolder = await window.showDirectoryPicker({
      id: "swiss-bracket-results",
      mode: "readwrite"
    });
    const resultsFolder = await appFolder.getDirectoryHandle("tournament-results", { create: true });
    let permission = await resultsFolder.queryPermission({ mode: "readwrite" });
    if (permission !== "granted") {
      permission = await resultsFolder.requestPermission({ mode: "readwrite" });
    }
    if (permission !== "granted") throw new Error("Write permission was not granted.");
    resultsDirectoryHandle = resultsFolder;
    try {
      await storeDirectoryHandle(resultsFolder);
      setResultsFolderStatus("Connected to folder: " + resultsFolder.name, false);
    } catch (error) {
      console.error("Could not remember the results folder.", error);
      setResultsFolderStatus("Folder connected for this visit, but the browser could not remember it: " + error.message, true);
    }
    await refreshPastEvents();
    if (currentTournamentRecord && !tournamentSaved) await saveCompletedTournament();
  } catch (error) {
    if (error.name === "AbortError") {
      setResultsFolderStatus("Folder selection was cancelled.", false);
      return;
    }
    console.error("Could not connect the results folder.", error);
    setResultsFolderStatus("Could not connect the results folder: " + error.message, true);
  }
}

function restoreTournamentRecord(record, allowIncomplete) {
  if (!record || record.version !== 1 || !Array.isArray(record.players) ||
    !Array.isArray(record.swissRounds) || !Array.isArray(record.cutRounds) ||
    !Array.isArray(record.cutSeeds)) {
    throw new Error("This saved tournament has an unsupported format.");
  }
  const playersById = new Map();
  record.players.forEach(savedPlayer => {
    if (!Number.isInteger(savedPlayer.id) || typeof savedPlayer.name !== "string" ||
      playersById.has(savedPlayer.id)) {
      throw new Error("This saved tournament contains invalid player data.");
    }
    playersById.set(savedPlayer.id, {
      ...savedPlayer,
      opponents: Array.isArray(savedPlayer.opponents) ? [...savedPlayer.opponents] : []
    });
  });
  const cutSeeds = new Map(record.cutSeeds.map(item => [item.id, item.seed]));

  function getPlayer(id, isCut) {
    const player = playersById.get(id);
    if (!player) throw new Error("A match refers to a player that is missing from this save.");
    return isCut ? { ...player, seed: cutSeeds.get(id) } : player;
  }

  function restoreRounds(savedRounds, isCut) {
    return savedRounds.map(round => {
      if (!round || !Array.isArray(round.matches)) {
        throw new Error("This saved tournament contains an invalid round.");
      }
      return {
        number: round.number,
        isCut,
        matches: round.matches.map(match => {
          if (!match || !Number.isInteger(match.player1Id) ||
            (match.player2Id !== null && !Number.isInteger(match.player2Id))) {
            throw new Error("This saved tournament contains an invalid match.");
          }
          return {
            player1: getPlayer(match.player1Id, isCut),
            player2: match.player2Id === null ? null : getPlayer(match.player2Id, isCut),
            result: match.result,
            score: match.score ? { ...match.score } : null,
            advancingPlayerId: match.advancingPlayerId === undefined ? null : match.advancingPlayerId
          };
        })
      };
    });
  }

  const restoredSwissRounds = restoreRounds(record.swissRounds, false);
  const restoredCutRounds = restoreRounds(record.cutRounds, true);
  const roundsComplete = rounds => rounds.length > 0 && rounds.every(round =>
    round.matches.every(match => !match.player2 || match.result)
  );
  if (!allowIncomplete) {
    if (!roundsComplete(restoredSwissRounds) ||
      !restoredCutRounds.length ||
      !restoredCutRounds.every(round => round.matches.every(match =>
        !match.player2 || (match.result && (match.result !== "draw" || match.advancingPlayerId !== null))
      ))) {
      throw new Error("This tournament save does not contain completed match results.");
    }
    const finalRound = restoredCutRounds[restoredCutRounds.length - 1];
    if (finalRound.matches.length !== 1 || !matchWinner(finalRound.matches[0])) {
      throw new Error("This tournament save does not contain a decided champion.");
    }
  }
  return {
    players: [...playersById.values()],
    swissRounds: restoredSwissRounds,
    cutRounds: restoredCutRounds,
    finalized: Boolean(record.finalized || restoredCutRounds.length)
  };
}

function updateTournamentHeaderSummary(status) {
  const statusLabel = status === "completed" ? "Completed" : status === "active" ? "Live" : "Local";
  const roundLabel = cutRounds.length
    ? "Top cut · round " + cutRounds.length
    : swissRounds.length ? "Swiss · round " + swissRounds.length : "No rounds yet";
  tournamentSummaryStatus.textContent = statusLabel;
  tournamentSummaryStatus.dataset.status = status;
  tournamentSummaryGame.textContent = tournamentGame;
  tournamentSummaryPlayers.textContent =
    players.length + (players.length === 1 ? " player" : " players");
  tournamentSummaryRound.textContent = roundLabel;
  tournamentSummary.hidden = false;
}

async function persistCloudTournament(status) {
  if (!cloudConfigured || !firestore || !cloudTournamentId || !canManageTournaments()) return;
  try {
    const state = buildTournamentRecord();
    await firestore.collection("tournaments").doc(cloudTournamentId).set({
      status,
      state,
      timer: serializeSharedTimer(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    updateTournamentHeaderSummary(status);
    tournamentSaveStatus.textContent = "";
  } catch (error) {
    console.error("Could not save live tournament results.", error);
    tournamentSaveStatus.textContent = "Could not save live results: " + error.message;
  }
}

function applyCloudTournamentState(listing, canEdit) {
  const state = listing.state;
  const restored = restoreTournamentRecord(state, true);
  players = restored.players;
  attachRegistrationUids(cloudTournamentRecords.get(cloudTournamentId));
  swissRounds = restored.swissRounds;
  cutRounds = restored.cutRounds;
  finalized = restored.finalized;
  tournamentId = state.id || cloudTournamentId;
  tournamentName = listing.name || state.name;
  tournamentDate = listing.date || state.date;
  tournamentLocation = listing.location || state.location || "";
  tournamentGame = listing.game || state.game || "Other";
  currentTournamentRecord = state;
  tournamentSaved = true;
  viewingSavedTournament = !canEdit;
  headerTimerGroup.hidden = false;
  activeTournamentName.textContent = tournamentName;
  activeTournamentDate.textContent = "Tournament date: " + tournamentDate +
    (tournamentLocation ? " · " + tournamentLocation : "");
  updateTournamentHeaderSummary(listing.status || "active");
  tournamentSaveStatus.textContent = "";
  saveResultsButton.hidden = true;
  setupScreen.hidden = true;
  tournament.hidden = false;
  selectIntroTab(false);
  cutSetup.hidden = !canEdit || !finalized || cutRounds.length > 0;
  cutCard.hidden = !cutRounds.length;
  cutError.textContent = "";
  selectSwissTab(true);
  refreshStandings();
  renderSwissBracket();
  if (cutRounds.length) renderCut();
  else {
    cutActions.replaceChildren();
    championElement.hidden = true;
  }
}

function tournamentFileName(record) {
  const fileStem = (record.date + "-" + record.name + "-" + record.id)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (fileStem || "tournament-results") + ".json";
}

async function saveCompletedTournament(forceSave) {
  if (tournamentSaving || (tournamentSaved && !forceSave)) return;
  tournamentSaving = true;
  saveResultsButton.hidden = false;
  saveResultsButton.disabled = true;
  try {
    if (!currentTournamentRecord) currentTournamentRecord = buildTournamentRecord();
    const record = currentTournamentRecord;
    const targetDirectory = resultsDirectoryHandle;
    if (!targetDirectory) {
      tournamentSaveStatus.textContent = "Choose an app folder to save results.";
      return;
    }
    tournamentSaveStatus.textContent = "Saving tournament JSON…";
    const fileName = tournamentFileName(record);
    const fileHandle = await targetDirectory.getFileHandle(
      fileName,
      { create: true }
    );
    const writable = await fileHandle.createWritable();
    try {
      await writable.write(JSON.stringify(record, null, 2));
      await writable.close();
    } catch (error) {
      try {
        await writable.abort();
      } catch (abortError) {
        console.error("Could not abort the incomplete tournament file.", abortError);
      }
      throw error;
    }
    if (tournamentId === record.id) {
      tournamentSaved = true;
      saveResultsButton.textContent = "Save JSON again";
      tournamentSaveStatus.textContent = "Saved " + fileName + " in " + targetDirectory.name + ".";
    }
    await refreshPastEvents();
  } catch (error) {
    console.error("Could not save tournament results.", error);
    tournamentSaveStatus.textContent = "Could not save tournament JSON: " + error.message;
  } finally {
    tournamentSaving = false;
    saveResultsButton.disabled = false;
  }
}

function viewSavedTournamentRecord(record) {
  try {
    const restored = restoreTournamentRecord(record);
    players = restored.players;
    swissRounds = restored.swissRounds;
    cutRounds = restored.cutRounds;
    tournamentId = record.id;
    tournamentName = record.name;
    tournamentDate = record.date;
    tournamentLocation = record.location || "";
    tournamentGame = record.game || "Other";
    currentTournamentRecord = record;
    tournamentSaved = true;
    viewingSavedTournament = true;
    finalized = true;
    activeTournamentName.textContent = tournamentName;
    activeTournamentDate.textContent = "Tournament date: " + tournamentDate +
      (tournamentLocation ? " · " + tournamentLocation : "");
    updateTournamentHeaderSummary("completed");
    tournamentSaveStatus.textContent = "Viewing saved results (read only).";
    saveResultsButton.hidden = false;
    saveResultsButton.disabled = false;
    saveResultsButton.textContent = "Save JSON again";
    setupScreen.hidden = true;
    tournament.hidden = false;
    headerTimerGroup.hidden = false;
    selectIntroTab(false);
    cutSetup.hidden = true;
    cutCard.hidden = false;
    selectSwissTab(false);
    refreshStandings();
    renderSwissBracket();
    renderCut();
  } catch (error) {
    console.error("Could not open saved tournament.", error);
    tournamentSaveStatus.textContent = "Could not open this tournament: " + error.message;
  }
}

function setDefaultTournamentDate() {
  const today = new Date();
  tournamentDateInput.value = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
}

function returnToTournaments() {
  tournament.hidden = true;
  setupScreen.hidden = false;
  headerTimerGroup.hidden = true;
  profilePageOpen = false;
  profilePage.hidden = true;
  profileReturnToTournament = false;
  closeMobileMenu();
  if (cloudTournamentUnsubscribe) {
    cloudTournamentUnsubscribe();
    cloudTournamentUnsubscribe = null;
  }
  cloudTournamentId = null;
  if (cloudConfigured) selectDashboardTab("current");
  else selectIntroTab(false);
}

homeButton.addEventListener("click", returnToTournaments);

function startTournament(options) {
  const settings = options || {};
  if (cloudConfigured && (!signedInUser || !canManageTournaments() || !settings.cloudId)) {
    const message = "Sign in with an approved account and start from an online tournament listing.";
    setupError.textContent = message;
    listingStatus.textContent = message;
    return;
  }
  const eventName = settings.name || tournamentNameInput.value.trim();
  const eventDate = settings.date || tournamentDateInput.value;
  const eventLocation = settings.location || "";
  const names = settings.playerNames || namesInput.value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
  const playerUids = settings.playerUids || names.map(() => null);
  const playerPhotoURLs = settings.playerPhotoURLs || names.map(() => null);
  const uniqueNames = new Set(names.map(name => name.toLocaleLowerCase()));
  const showStartError = message => {
    setupError.textContent = message;
    if (cloudConfigured) listingStatus.textContent = message;
  };
  if (!eventName) {
    showStartError("Enter a tournament name.");
    if (!cloudConfigured) tournamentNameInput.focus();
    return;
  }
  if (!eventDate) {
    showStartError("Choose a tournament date.");
    if (!cloudConfigured) tournamentDateInput.focus();
    return;
  }
  if (names.length < 2) {
    showStartError("Enter at least two player names.");
    return;
  }
  if (uniqueNames.size !== names.length) {
    showStartError("Registered player names must be unique.");
    return;
  }
  setupError.textContent = "";
  tournamentId = settings.cloudId || makeTournamentId();
  cloudTournamentId = settings.cloudId || null;
  if (cloudTournamentId && timerSharedTournamentId !== cloudTournamentId) {
    timerDuration = 20 * 60 * 1000;
    timerRemaining = timerDuration;
    timerStartedAt = null;
    timerSharedTournamentId = cloudTournamentId;
  }
  cloudTournamentCompleted = false;
  tournamentName = eventName;
  tournamentDate = eventDate;
  tournamentLocation = eventLocation;
  tournamentGame = settings.game || "Other";
  currentTournamentRecord = null;
  tournamentSaved = false;
  tournamentSaving = false;
  viewingSavedTournament = false;
  activeTournamentName.textContent = tournamentName;
  activeTournamentDate.textContent = "Tournament date: " + tournamentDate +
    (tournamentLocation ? " · " + tournamentLocation : "");
  if (cloudTournamentId) {
    tournamentSaveStatus.textContent = "";
  } else if (resultsDirectoryHandle) {
    tournamentSaveStatus.textContent = "Results will be saved locally after the champion is decided.";
  } else {
    tournamentSaveStatus.textContent = "Local tournament mode does not save results online.";
  }
  headerTimerGroup.hidden = false;
  saveResultsButton.hidden = true;
  saveResultsButton.textContent = "Save results";
  players = names.map((name, order) => ({
    id: order,
    name,
    uid: playerUids[order] || null,
    photoURL: playerPhotoURLs[order] || null,
    order,
    wins: 0,
    losses: 0,
    draws: 0,
    matchPoints: 0,
    opponentPoints: 0,
    opponentStrength: 0,
    opponents: [],
    hadBye: false
  }));
  swissRounds = [];
  cutRounds = [];
  finalized = false;
  cutSetup.hidden = true;
  cutCard.hidden = true;
  cutError.textContent = "";
  championElement.hidden = true;
  championElement.textContent = "";
  selectSwissTab(false);
  setupScreen.hidden = true;
  tournament.hidden = false;
  updateTimer();
  refreshStandings();
  swissRounds.push(makeRound(standings(), previousSwissPairs(), 1, false));
  renderSwissBracket();
  updateTournamentHeaderSummary(cloudTournamentId ? "active" : "local");
  if (cloudTournamentId) persistCloudTournament("active");
}

document.querySelector("#start-button").addEventListener("click", () => startTournament());
chooseResultsFolderButton.addEventListener("click", chooseResultsFolder);
saveResultsButton.addEventListener("click", () => saveCompletedTournament(true));

nextRoundButton.addEventListener("click", () => {
  if (!commitRoundScores(swissRounds[swissRounds.length - 1], swissBracket, false)) {
    updateSwissControls();
    return;
  }
  refreshStandings();
  swissRounds.push(makeRound(standings(), previousSwissPairs(), swissRounds.length + 1, false));
  renderSwissBracket();
  persistCloudTournament("active");
});

undoRoundButton.addEventListener("click", () => {
  if (swissRounds.length < 2 || finalized || viewingSavedTournament) return;
  const currentRound = swissRounds[swissRounds.length - 1];
  const hasDraftScores = currentRound.matches.some(match =>
    match.scoreDraft && Object.values(match.scoreDraft).some(value => value !== "")
  );
  if (hasDraftScores && !window.confirm("Undo the last round and discard its entered scores?")) return;
  swissRounds.pop();
  refreshStandings();
  renderSwissBracket();
  persistCloudTournament("active");
});

finalizeButton.addEventListener("click", () => {
  if (!commitRoundScores(swissRounds[swissRounds.length - 1], swissBracket, false)) {
    updateSwissControls();
    return;
  }
  refreshStandings();
  finalized = true;
  renderSwissBracket();
  cutSetup.hidden = !canManageTournaments();
  cutSizeInput.max = String(players.length);
  cutSizeInput.value = String(Math.min(8, players.length));
  persistCloudTournament("active");
});

document.querySelector("#create-cut-button").addEventListener("click", () => {
  const size = Number(cutSizeInput.value);
  if (!Number.isInteger(size) || size < 2 || size > players.length) {
    cutError.textContent = "Choose a whole number from 2 to " + players.length + ".";
    return;
  }
  cutError.textContent = "";
  const seededPlayers = standings().slice(0, size).map((player, index) => ({
    ...player,
    seed: index + 1
  }));
  cutRounds = [makeRound(seededPlayers, new Set(), 1, true)];
  cutSetup.hidden = true;
  cutCard.hidden = false;
  renderCut();
  persistCloudTournament("active");
});

window.addEventListener("resize", () => {
  if (swissRounds.length) {
    drawBracketLinks(swissBracket, swissRounds, swissBracket.querySelector(".bracket-links"));
  }
  if (!cutCard.hidden && cutRounds.length) {
    drawBracketLinks(cutBracket, cutRounds, cutBracket.querySelector(".bracket-links"));
  }
});

renderAvatarPresets();
setDefaultTournamentDate();
document.querySelector("#listing-date").value = tournamentDateInput.value;
setAccountMode("sign-in");
initializeCloud();
if (!cloudConfigured) initializeResultsFolder();

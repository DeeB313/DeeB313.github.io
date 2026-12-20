// Authentication, profiles, and online tournament listings.

const tournamentArtworkPaths = {
  YGO: "./images/ygo_yugikaiba.png",
  OPTCG: "./images/optcg_op01.png",
  Other: "./images/other_naruto.png"
};
const defaultTournamentArtworkPositions = {
  YGO: { x: 50, y: 50, zoom: 100 },
  OPTCG: { x: 50, y: 50, zoom: 100 },
  Other: { x: 50, y: 50, zoom: 100 }
};
let tournamentArtworkPositions = {
  YGO: { x: 50, y: 50, zoom: 100 },
  OPTCG: { x: 50, y: 50, zoom: 100 },
  Other: { x: 50, y: 50, zoom: 100 }
};
const minArtworkZoom = 100;
const maxArtworkZoom = 400;
const artworkZoomStep = 25;
let artworkEditorPosition = { x: 50, y: 50, zoom: 100 };
let editingTournamentPosition = { x: 50, y: 50, zoom: 100 };
let editingTournamentListing = null;

function canManageTournaments() {
  return !cloudConfigured || signedInRole === "admin" || signedInRole === "approved";
}

function canRegisterForTournaments() {
  return signedInRole === "user" || signedInRole === "approved" || signedInRole === "admin";
}

function stopTournamentListingsListener() {
  if (tournamentArtworkUnsubscribe) {
    tournamentArtworkUnsubscribe();
    tournamentArtworkUnsubscribe = null;
  }
  tournamentArtworkPositions = normalizeTournamentArtworkPositions(null);
  if (tournamentListingsUnsubscribe) {
    tournamentListingsUnsubscribe();
    tournamentListingsUnsubscribe = null;
  }
  registrationListeners.forEach(unsubscribe => unsubscribe());
  registrationListeners.clear();
  cloudTournamentRecords.clear();
  cloudTournamentList.replaceChildren();
}

function uniqueRegistrationNames(registrations) {
  const usedNames = new Set();
  return registrations.map((registration, index) => {
    const baseName = registration.displayName || "Player " + (index + 1);
    let name = baseName;
    let suffix = 2;
    while (usedNames.has(name.toLocaleLowerCase())) {
      name = baseName + " (" + suffix + ")";
      suffix += 1;
    }
    usedNames.add(name.toLocaleLowerCase());
    return name;
  });
}

function attachRegistrationUids(listing) {
  if (!listing || !Array.isArray(listing.registrations)) return;
  const names = uniqueRegistrationNames(listing.registrations);
  const registrationByName = new Map(listing.registrations.map((registration, index) => [
    names[index],
    registration
  ]));
  players.forEach(player => {
    const registration = registrationByName.get(player.name);
    if (!registration) return;
    if (!player.uid) player.uid = registration.uid;
    if (!player.photoURL && registration.photoURL) player.photoURL = registration.photoURL;
  });
}

function makeAvatarPicture(preset) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
    '<rect width="128" height="128" rx="64" fill="' + preset.background + '"/>' +
    '<circle cx="97" cy="31" r="13" fill="' + preset.accent + '"/>' +
    '<circle cx="64" cy="48" r="23" fill="' + preset.foreground + '"/>' +
    '<path d="M18 122c3-27 21-43 46-43s43 16 46 43" fill="' + preset.foreground + '"/>' +
    '</svg>';
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

function getProfilePictureSource(photoURL) {
  const preset = avatarPresets.find(item => item.value === photoURL);
  if (preset) return preset.image;
  return typeof photoURL === "string" && /^https:\/\//i.test(photoURL)
    ? photoURL
    : defaultProfilePicture;
}

function renderAvatarPresets() {
  profileAvatarPresets.replaceChildren();
  avatarPresets.forEach(preset => {
    preset.value = "preset:" + preset.id;
    preset.image = makeAvatarPicture(preset);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "avatar-preset";
    button.dataset.photoValue = preset.value;
    button.title = preset.label;
    button.setAttribute("aria-label", preset.label + " avatar");
    button.setAttribute("aria-pressed", "false");
    const image = document.createElement("img");
    image.src = preset.image;
    image.alt = "";
    button.append(image);
    button.addEventListener("click", () =>
      saveProfilePicture(preset.value, preset.label + " avatar selected.")
    );
    profileAvatarPresets.append(button);
  });
}

function setProfileImage(image, photoURL, altText) {
  image.alt = altText;
  image.onerror = () => {
    image.onerror = null;
    image.src = defaultProfilePicture;
    image.alt = "Default profile picture";
  };
  image.src = getProfilePictureSource(photoURL);
}

function closeMobileMenu() {
  siteHeader.classList.remove("menu-open");
  mobileMenuToggle.setAttribute("aria-expanded", "false");
  mobileMenuToggle.setAttribute("aria-label", "Open menu");
}

function openProfilePage() {
  if (!signedInUser || profilePageOpen) return;
  profileReturnToTournament = !tournament.hidden;
  profilePageOpen = true;
  profilePage.hidden = false;
  setupScreen.hidden = true;
  tournament.hidden = true;
  closeMobileMenu();
}

function closeProfilePage() {
  if (!profilePageOpen) return;
  profilePageOpen = false;
  profilePage.hidden = true;
  tournament.hidden = !profileReturnToTournament;
  setupScreen.hidden = profileReturnToTournament;
  profileReturnToTournament = false;
}

function updateAccessControls() {
  if ((!signedInUser || !canManageTournaments()) && tournamentListingEditor.open) {
    tournamentListingEditor.close();
  }
  authControls.hidden = !cloudConfigured || Boolean(signedInUser);
  accountPanel.hidden = cloudConfigured && (!authStateReady || Boolean(signedInUser));
  signedInControls.hidden = !cloudConfigured || !signedInUser;
  if (!signedInUser) {
    profilePageOpen = false;
    profileReturnToTournament = false;
    closeMobileMenu();
  }
  profilePage.hidden = !cloudConfigured || !signedInUser || !profilePageOpen;
  siteNavigation.hidden = !cloudConfigured || !signedInUser;
  mobileMenuToggle.hidden = !cloudConfigured || !signedInUser;
  profileMenuButton.hidden = !cloudConfigured || !signedInUser;
  mobileProfileLink.hidden = !cloudConfigured || !signedInUser;
  accountStatus.hidden = Boolean(
    signedInUser && accountStatus.textContent.indexOf("Signed in.") === 0
  );
  createListingForm.hidden = !cloudConfigured || !signedInUser || !canManageTournaments();
  artworkEditor.hidden = !cloudConfigured || signedInRole !== "admin";
  createTournamentTab.hidden = !cloudConfigured || !signedInUser || !canManageTournaments();
  adminUsersPanel.hidden = !cloudConfigured || signedInRole !== "admin";
  manageUsersTab.hidden = !cloudConfigured || !signedInUser || signedInRole !== "admin";
  cloudTournamentPanel.hidden = !cloudConfigured || !signedInUser;
  document.querySelector("#setup").hidden = cloudConfigured;
  newEventPanel.hidden = cloudConfigured;
  document.querySelector("#setup-screen > .view-tabs").hidden = cloudConfigured;
  document.querySelector(".results-folder-tools").hidden = cloudConfigured;
  chooseResultsFolderButton.hidden = cloudConfigured && !canManageTournaments();
  saveResultsButton.hidden = cloudConfigured;
  selectDashboardTab(activeDashboardTab, true);
  if (signedInUser) {
    const displayName = signedInProfile && signedInProfile.displayName ||
      signedInUser.displayName || "Tournament player";
    const photoURL = signedInProfile && signedInProfile.photoURL;
    accountDisplayName.textContent = displayName;
    accountIdentity.textContent = signedInUser.email || "";
    accountRole.textContent = signedInRole;
    if (document.activeElement !== profileDisplayNameInput) {
      profileDisplayNameInput.value = displayName;
    }
    setProfileImage(
      accountPhoto,
      photoURL,
      photoURL ? displayName + "'s profile picture" : "Default profile picture"
    );
    setProfileImage(
      menuProfilePhoto,
      photoURL,
      photoURL ? "Open " + displayName + "'s profile" : "Open profile"
    );
    setProfileImage(mobileProfilePhoto, photoURL, "");
    profilePhotoUrlInput.value = typeof photoURL === "string" && /^https:\/\//i.test(photoURL)
      ? photoURL
      : "";
    profileAvatarPresets.querySelectorAll(".avatar-preset").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.photoValue === photoURL));
    });
    removeProfilePhotoButton.hidden = !photoURL;
    accountHeading.textContent = "Your account";
    accountDescription.textContent = "Your tournaments and access are ready. Sign out whenever you use a shared device.";
  } else {
    accountHeading.textContent = accountMode === "create-account"
      ? "Create your player account"
      : "Your tournament hub";
    accountDescription.textContent = accountMode === "create-account"
      ? "Create an account to register for tournaments."
      : "Sign in to browse tournaments and standings. Player accounts can register; viewers are read-only.";
  }
  if (cloudConfigured && signedInRole === "admin") {
    startAdminUsersListener();
  } else if (adminUsersUnsubscribe) {
    adminUsersUnsubscribe();
    adminUsersUnsubscribe = null;
    userApprovalList.replaceChildren();
  }
  if (cloudConfigured && signedInUser && tournamentListingsUnsubscribe === null) {
    startTournamentListingsListener();
  }
  if (cloudConfigured && signedInUser && tournamentArtworkUnsubscribe === null) {
    startTournamentArtworkSettingsListener();
  }
  if (signedInUser && cloudTournamentRecords.size) {
    renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
  }
  if (!signedInUser) stopTournamentListingsListener();
  updateTimer();
}

function selectDashboardTab(tabName, preserveDetails) {
  if (tabName === "create" && (!signedInUser || !canManageTournaments())) tabName = "current";
  if (tabName === "users" && (!signedInUser || signedInRole !== "admin")) tabName = "current";
  if (!preserveDetails) {
    if (cloudTournamentUnsubscribe) {
      cloudTournamentUnsubscribe();
      cloudTournamentUnsubscribe = null;
    }
    cloudTournamentId = null;
    profilePageOpen = false;
    profileReturnToTournament = false;
    profilePage.hidden = true;
    setupScreen.hidden = false;
    tournament.hidden = true;
    headerTimerGroup.hidden = true;
    openListingDetailsId = null;
    cloudListingDetails.hidden = true;
    listingStatus.hidden = false;
    closeMobileMenu();
  }
  activeDashboardTab = tabName;
  const tabs = [
    { name: "current", button: currentTournamentsTab, panel: currentTournamentsPanel },
    { name: "create", button: createTournamentTab, panel: createTournamentPanel },
    { name: "past", button: pastTournamentsTab, panel: pastTournamentsPanel },
    { name: "users", button: manageUsersTab, panel: adminUsersPanel }
  ];
  tabs.forEach(tab => {
    const selected = tab.name === tabName;
    tab.button.setAttribute("aria-selected", String(selected));
    tab.button.tabIndex = selected ? 0 : -1;
    tab.panel.hidden = !selected || tab.button.hidden;
  });
  requestAnimationFrame(refreshVisibleArtworkPositions);
}

function moveDashboardTab(direction) {
  const tabs = [currentTournamentsTab, createTournamentTab, pastTournamentsTab, manageUsersTab]
    .filter(tab => !tab.hidden);
  const currentIndex = tabs.findIndex(tab => tab.getAttribute("aria-selected") === "true");
  const nextIndex = (currentIndex + direction + tabs.length) % tabs.length;
  const nextTab = tabs[nextIndex];
  const tabNames = new Map([
    [currentTournamentsTab, "current"],
    [createTournamentTab, "create"],
    [pastTournamentsTab, "past"],
    [manageUsersTab, "users"]
  ]);
  selectDashboardTab(tabNames.get(nextTab));
  nextTab.focus();
}

[currentTournamentsTab, createTournamentTab, pastTournamentsTab, manageUsersTab]
  .forEach((tab, index, tabs) => {
    tab.addEventListener("click", () => {
      const names = ["current", "create", "past", "users"];
      selectDashboardTab(names[index]);
    });
    tab.addEventListener("keydown", event => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        moveDashboardTab(event.key === "ArrowRight" ? 1 : -1);
      }
    });
  });

mobileMenuToggle.addEventListener("click", () => {
  const expanded = siteHeader.classList.toggle("menu-open");
  mobileMenuToggle.setAttribute("aria-expanded", String(expanded));
  mobileMenuToggle.setAttribute("aria-label", expanded ? "Close menu" : "Open menu");
});

profileMenuButton.addEventListener("click", openProfilePage);
mobileProfileLink.addEventListener("click", openProfilePage);
closeProfilePageButton.addEventListener("click", closeProfilePage);

profileDetailsForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!signedInUser || !firestore) {
    profileDetailsStatus.textContent = "Sign in to update your profile.";
    return;
  }
  const displayName = profileDisplayNameInput.value.trim();
  if (!displayName || displayName.length > 60) {
    profileDetailsStatus.textContent = "Enter a display name between 1 and 60 characters.";
    return;
  }

  const saveButton = profileDetailsForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  profileDetailsStatus.textContent = "Saving profile…";
  try {
    await firestore.collection("users").doc(signedInUser.uid).update({ displayName });
    signedInProfile = { ...(signedInProfile || {}), displayName };
    accountDisplayName.textContent = displayName;
    profileDetailsStatus.textContent = "Display name updated.";
  } catch (error) {
    console.error("Could not update the display name.", error);
    profileDetailsStatus.textContent = "Could not update display name: " + error.message;
  } finally {
    saveButton.disabled = false;
  }
});

function startAdminUsersListener() {
  if (!firestore || adminUsersUnsubscribe) return;
  adminUsersUnsubscribe = firestore.collection("users").orderBy("email").onSnapshot(snapshot => {
    userApprovalList.replaceChildren();
    adminUserCount.textContent = snapshot.size + " account" + (snapshot.size === 1 ? "" : "s");
    if (snapshot.empty) {
      const emptyState = document.createElement("p");
      emptyState.className = "admin-empty-state";
      emptyState.textContent = "No registered accounts yet.";
      userApprovalList.append(emptyState);
      return;
    }
    snapshot.forEach(userDocument => {
      const user = userDocument.data();
      const row = document.createElement("div");
      row.className = "user-approval-row";
      const person = document.createElement("div");
      person.className = "user-approval-person";
      const avatar = document.createElement("img");
      avatar.className = "user-approval-avatar";
      const userName = user.displayName || user.email || "User";
      setProfileImage(
        avatar,
        user.photoURL,
        user.photoURL ? userName + "'s profile picture" : "Default profile picture"
      );
      const identity = document.createElement("div");
      identity.className = "user-approval-identity";
      const displayName = document.createElement("div");
      displayName.className = "user-approval-name";
      displayName.textContent = user.displayName || "Unnamed account";
      const email = document.createElement("div");
      email.className = "user-approval-email";
      email.textContent = user.email || "No email address";
      identity.append(displayName, email);
      person.append(avatar, identity);
      const roleControl = document.createElement("div");
      roleControl.className = "user-approval-control";
      const roleLabel = document.createElement("label");
      roleLabel.textContent = "Access level";
      const roleSelect = document.createElement("select");
      [
        { value: "user", label: "Player · can register" },
        { value: "viewer", label: "Viewer · watch only" },
        { value: "approved", label: "Approved · manage events" },
        { value: "admin", label: "Admin · full access" }
      ].forEach(role => {
        const option = document.createElement("option");
        option.value = role.value;
        option.textContent = role.label;
        roleSelect.append(option);
      });
      roleSelect.value = user.role || "user";
      roleSelect.setAttribute("aria-label", "Access level for " + (user.email || user.displayName || userDocument.id));
      roleControl.append(roleLabel, roleSelect);
      roleSelect.addEventListener("change", async () => {
        roleSelect.disabled = true;
        try {
          await firestore.collection("users").doc(userDocument.id).update({ role: roleSelect.value });
          accountStatus.textContent = "Updated access for " + (user.displayName || user.email || "account") + ".";
        } catch (error) {
          console.error("Could not update user access.", error);
          accountStatus.textContent = "Could not update user access: " + error.message;
          roleSelect.value = user.role || "user";
        } finally {
          roleSelect.disabled = false;
        }
      });
      row.append(person, roleControl);
      userApprovalList.append(row);
    });
  }, error => {
    console.error("Could not load user accounts.", error);
    accountStatus.textContent = "Could not load user accounts: " + error.message;
  });
}

function startTournamentListingsListener() {
  if (!firestore || !signedInUser || tournamentListingsUnsubscribe) return;
  cloudTournamentPanel.hidden = false;
  tournamentListingsUnsubscribe = firestore.collection("tournaments").orderBy("date", "asc")
    .onSnapshot(snapshot => {
      const currentIds = new Set(snapshot.docs.map(document => document.id));
      snapshot.docs.forEach(tournamentDocument => {
        const id = tournamentDocument.id;
        const previous = cloudTournamentRecords.get(id);
        cloudTournamentRecords.set(id, {
          id,
          ...tournamentDocument.data(),
          registrations: previous ? previous.registrations : []
        });
        if (!registrationListeners.has(id)) {
          const unsubscribe = tournamentDocument.ref.collection("registrations").onSnapshot(
            registrationsSnapshot => {
              const listing = cloudTournamentRecords.get(id);
              if (!listing) return;
              listing.registrations = registrationsSnapshot.docs.map(registration => registration.data());
              if (cloudTournamentId === id && !tournament.hidden) {
                attachRegistrationUids(listing);
                renderSwissBracket();
                if (cutRounds.length) renderCut();
              }
              renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
            },
            error => {
              console.error("Could not watch tournament registrations.", error);
              listingStatus.textContent = "Could not watch registrations: " + error.message;
            }
          );
          registrationListeners.set(id, unsubscribe);
        }
      });
      Array.from(cloudTournamentRecords.keys()).forEach(id => {
        if (!currentIds.has(id)) {
          cloudTournamentRecords.delete(id);
          if (registrationListeners.has(id)) {
            registrationListeners.get(id)();
            registrationListeners.delete(id);
          }
        }
      });
      renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
    }, error => {
      console.error("Could not load tournament listings.", error);
      listingStatus.textContent = "Could not load tournament listings: " + error.message;
    });
}

function startTournamentArtworkSettingsListener() {
    if (!firestore || !signedInUser || tournamentArtworkUnsubscribe) return;
    tournamentArtworkUnsubscribe = firestore.collection("settings").doc("tournamentArtwork")
      .onSnapshot(snapshot => {
        const settings = snapshot.exists ? snapshot.data() : null;
        tournamentArtworkPositions = normalizeTournamentArtworkPositions(
          settings && settings.positions
        );
        loadTournamentArtworkEditorPosition();
        if (cloudTournamentRecords.size) {
          renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
        }
      }, error => {
        console.error("Could not load tournament artwork settings.", error);
        listingStatus.textContent = "Could not load artwork framing settings: " + error.message;
      });
}

function renderCloudTournamentListings(listings) {
  renderCurrentTournamentListings(listings.filter(listing =>
    listing.status === "registration" || listing.status === "active"
  ));
  renderPastTournamentListings(listings.filter(listing =>
    listing.status === "completed" && listing.state
  ));
}

function createDashboardEmptyState(message) {
  const emptyState = document.createElement("p");
  emptyState.className = "dashboard-empty";
  emptyState.textContent = message;
  return emptyState;
}

function createTournamentCard(listing, positionOverride) {
  const card = document.createElement("article");
  card.className = "cloud-tournament-card";
  const game = listing.game || (listing.state && listing.state.game) || "Other";
  card.dataset.game = Object.prototype.hasOwnProperty.call(tournamentArtworkPaths, game)
    ? game
    : "Other";
  const artwork = document.createElement("div");
  artwork.className = "cloud-tournament-art";
  artwork.setAttribute("aria-hidden", "true");
  const artworkPath = tournamentArtworkPaths[card.dataset.game];
  const artworkPosition = positionOverride || normalizedArtworkPosition(
    listing.bannerPosition,
    tournamentArtworkPositions[card.dataset.game]
  );
  const artworkImage = document.createElement("img");
  artworkImage.className = "cloud-tournament-art-image";
  artworkImage.alt = "";
  artworkImage.draggable = false;
  artworkImage.artworkPosition = artworkPosition;
  if (artworkPath) artworkImage.src = artworkPath;
  artwork.append(artworkImage);
  const updateArtworkImage = () =>
    applyArtworkImagePosition(artwork, artworkImage, artworkPosition);
  artworkImage.addEventListener("load", updateArtworkImage);
  requestAnimationFrame(updateArtworkImage);
  const content = document.createElement("div");
  content.className = "cloud-tournament-content";
  const gameLabel = document.createElement("span");
  gameLabel.className = "cloud-tournament-game";
  gameLabel.textContent = card.dataset.game;
  const title = document.createElement("h3");
  title.textContent = listing.name || "Untitled tournament";
  const heading = document.createElement("div");
  heading.className = "cloud-tournament-heading";
  heading.append(gameLabel, title);
  content.append(heading);
  card.append(artwork, content);
  return { card, content, artwork, artworkImage };
}

function refreshVisibleArtworkPositions() {
  document.querySelectorAll(".cloud-tournament-art-image").forEach(image => {
    const artwork = image.parentElement;
    if (artwork && artwork.getBoundingClientRect().width) {
      applyArtworkImagePosition(artwork, image, image.artworkPosition);
    }
  });
}

function appendTournamentEditButton(card, listing) {
  if (!signedInUser || !canManageTournaments()) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tournament-edit-button";
  button.title = "Edit tournament banner and information";
  button.setAttribute(
    "aria-label",
    "Edit banner and information for " + (listing.name || "Untitled tournament")
  );
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">' +
    '<path d="m3 21 3.75-.75L19.5 7.5l-3-3L3.75 17.25 3 21Zm11.25-15 3 3M13 21h8"/>' +
    '</svg>';
  button.addEventListener("click", () => openTournamentListingEditor(listing));
  card.append(button);
}

function normalizedArtworkPosition(position, fallback) {
  const x = position && position.x !== null && position.x !== undefined
    ? Number(position.x)
    : Number.NaN;
  const y = position && position.y !== null && position.y !== undefined
    ? Number(position.y)
    : Number.NaN;
  const zoom = position && position.zoom !== null && position.zoom !== undefined
    ? Number(position.zoom)
    : Number.NaN;
  return {
    x: Number.isFinite(x) ? Math.min(100, Math.max(0, Math.round(x))) : fallback.x,
    y: Number.isFinite(y) ? Math.min(100, Math.max(0, Math.round(y))) : fallback.y,
    zoom: Number.isFinite(zoom)
      ? Math.min(maxArtworkZoom, Math.max(minArtworkZoom, Math.round(zoom / artworkZoomStep) * artworkZoomStep))
      : fallback.zoom
  };
}

function artworkImageBounds(artwork, image, zoom) {
  const bounds = artwork.getBoundingClientRect();
  if (!image.naturalWidth || !image.naturalHeight || !bounds.width || !bounds.height) {
    return { x: 0, y: 0 };
  }
  const coverScale = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  return {
    x: Math.max(0, image.naturalWidth * coverScale * zoom / 100 - bounds.width),
    y: Math.max(0, image.naturalHeight * coverScale * zoom / 100 - bounds.height)
  };
}

function applyArtworkImagePosition(artwork, image, position) {
  const bounds = artwork.getBoundingClientRect();
  if (!image.naturalWidth || !image.naturalHeight || !bounds.width || !bounds.height) return;
  const coverScale = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  const zoomScale = coverScale * position.zoom / 100;
  const overflow = artworkImageBounds(artwork, image, position.zoom);
  image.style.width = image.naturalWidth * zoomScale + "px";
  image.style.height = image.naturalHeight * zoomScale + "px";
  image.style.left = -overflow.x * position.x / 100 + "px";
  image.style.top = -overflow.y * position.y / 100 + "px";
}

function updateArtworkPositionOutputs(position, positionOutput, zoomOutput) {
  positionOutput.value = "Pan " + position.x + "%, " + position.y + "%";
  positionOutput.textContent = positionOutput.value;
  zoomOutput.value = position.zoom + "%";
  zoomOutput.textContent = zoomOutput.value;
}

function attachArtworkPanControls(card, artwork, image, position, onChange) {
  card.classList.add("artwork-pan-preview");
  let drag = null;
  image.addEventListener("load", () => applyArtworkImagePosition(artwork, image, position));
  card.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !image.naturalWidth) return;
    const overflow = artworkImageBounds(artwork, image, position.zoom);
    drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: position.x,
      startY: position.y,
      overflowX: overflow.x,
      overflowY: overflow.y
    };
    card.setPointerCapture(event.pointerId);
    card.classList.add("is-dragging");
    event.preventDefault();
  });
  card.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    if (drag.overflowX > 0) {
      position.x = Math.min(100, Math.max(0, Math.round(
        drag.startX - deltaX / drag.overflowX * 100
      )));
    }
    if (drag.overflowY > 0) {
      position.y = Math.min(100, Math.max(0, Math.round(
        drag.startY - deltaY / drag.overflowY * 100
      )));
    }
    applyArtworkImagePosition(artwork, image, position);
    onChange(position);
  });
  const stopDragging = event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    card.classList.remove("is-dragging");
  };
  card.addEventListener("pointerup", stopDragging);
  card.addEventListener("pointercancel", stopDragging);
  card.addEventListener("lostpointercapture", () => {
    drag = null;
    card.classList.remove("is-dragging");
  });
}

function adjustArtworkZoom(position, change, preview, positionOutput, zoomOutput) {
  position.zoom = Math.min(maxArtworkZoom, Math.max(minArtworkZoom, position.zoom + change));
  const image = preview.querySelector(".cloud-tournament-art-image");
  if (image) applyArtworkImagePosition(image.parentElement, image, position);
  updateArtworkPositionOutputs(position, positionOutput, zoomOutput);
}

function normalizeTournamentArtworkPositions(positions) {
  return {
    YGO: normalizedArtworkPosition(positions && positions.YGO, defaultTournamentArtworkPositions.YGO),
    OPTCG: normalizedArtworkPosition(positions && positions.OPTCG, defaultTournamentArtworkPositions.OPTCG),
    Other: normalizedArtworkPosition(positions && positions.Other, defaultTournamentArtworkPositions.Other)
  };
}

function renderTournamentArtworkPreview() {
  const game = artworkGameInput.value;
  const position = artworkEditorPosition;
  updateArtworkPositionOutputs(position, artworkPositionValue, artworkZoomValue);
  const { card, content, artwork, artworkImage } = createTournamentCard({
    name: "Example " + game + " tournament",
    game
  }, position);
  attachArtworkPanControls(card, artwork, artworkImage, position, currentPosition => {
    updateArtworkPositionOutputs(currentPosition, artworkPositionValue, artworkZoomValue);
  });
  const details = document.createElement("p");
  details.textContent = "Example date · Example venue · 24 registered";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "View details";
  content.append(details, button);
  artworkPreview.replaceChildren(card);
}

function loadTournamentArtworkEditorPosition() {
  artworkEditorPosition = {
    ...tournamentArtworkPositions[artworkGameInput.value]
  };
  renderTournamentArtworkPreview();
}

function renderCurrentTournamentListings(listings) {
  cloudTournamentList.replaceChildren();
  if (!listings.length) {
    cloudTournamentList.append(createDashboardEmptyState("No current tournaments."));
    return;
  }
  listings.forEach(listing => {
    const { card, content } = createTournamentCard(listing);
    const details = document.createElement("p");
    details.textContent = [
      listing.date || "Date not set",
      listing.location || "Location not set",
      listing.registrations.length + " registered"
    ].join(" · ");
    if (listing.description) {
      const description = document.createElement("p");
      description.className = "cloud-tournament-description";
      description.textContent = listing.description;
      content.append(description);
    }
    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.textContent = "View details";
    viewButton.addEventListener("click", () => openCloudTournamentDetails(listing));
    content.append(details, viewButton);
    appendTournamentEditButton(card, listing);
    cloudTournamentList.append(card);
  });
  if (openListingDetailsId) {
    const openedListing = listings.find(listing => listing.id === openListingDetailsId);
    if (openedListing) renderCloudListingDetails(openedListing);
  }
}

function renderPastTournamentListings(listings) {
  pastCloudTournamentList.replaceChildren();
  if (!listings.length) {
    pastCloudTournamentList.append(createDashboardEmptyState("No previous results."));
    return;
  }
  listings.forEach(listing => {
    const { card, content } = createTournamentCard(listing);
    const details = document.createElement("p");
    const state = listing.state;
    details.textContent = (listing.date || "Date not set") + " · " +
      (listing.location || state.location || "Location not set") + " · " +
      ((state.players && state.players.length) || 0) + " players · " +
      ((state.swissRounds && state.swissRounds.length) || 0) + " Swiss rounds · " +
      ((state.cutRounds && state.cutRounds.length) || 0) + " top-cut rounds";
    if (listing.description) {
      const description = document.createElement("p");
      description.className = "cloud-tournament-description";
      description.textContent = listing.description;
      content.append(description);
    }
    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.textContent = "View standings and scores";
    viewButton.addEventListener("click", () => watchCloudTournament(listing.id, false));
    content.append(details, viewButton);
    appendTournamentEditButton(card, listing);
    pastCloudTournamentList.append(card);
  });
}

function openTournamentListingEditor(listing) {
  if (!signedInUser || !canManageTournaments()) return;
  editingTournamentListing = listing;
  listingEditNameInput.value = listing.name || "";
  listingEditDateInput.value = listing.date || "";
  listingEditLocationInput.value = listing.location || "";
  listingEditGameInput.value = listing.game ||
    (listing.state && listing.state.game) || "Other";
  listingEditDescriptionInput.value = listing.description || "";
  const game = listingEditGameInput.value;
  editingTournamentPosition = normalizedArtworkPosition(
    listing.bannerPosition,
    tournamentArtworkPositions[game] || defaultTournamentArtworkPositions.Other
  );
  updateArtworkPositionOutputs(
    editingTournamentPosition,
    listingEditPositionValue,
    listingEditZoomValue
  );
  listingEditStatus.textContent = "";
  renderTournamentListingEditorPreview();
  tournamentListingEditor.showModal();
}

function renderTournamentListingEditorPreview() {
  if (!editingTournamentListing) return;
  const position = editingTournamentPosition;
  updateArtworkPositionOutputs(position, listingEditPositionValue, listingEditZoomValue);
  const listing = {
    ...editingTournamentListing,
    name: listingEditNameInput.value.trim() || "Tournament name",
    date: listingEditDateInput.value || "Date not set",
    location: listingEditLocationInput.value.trim() || "Location not set",
    game: listingEditGameInput.value,
    description: listingEditDescriptionInput.value.trim(),
    bannerPosition: position
  };
  const { card, content, artwork, artworkImage } = createTournamentCard(listing, position);
  attachArtworkPanControls(card, artwork, artworkImage, position, currentPosition => {
    updateArtworkPositionOutputs(currentPosition, listingEditPositionValue, listingEditZoomValue);
  });
  const details = document.createElement("p");
  details.textContent = [
    listing.date,
    listing.location,
    (Array.isArray(editingTournamentListing.registrations)
      ? editingTournamentListing.registrations.length
      : 0) + " registered"
  ].join(" · ");
  content.append(details);
  if (listing.description) {
    const description = document.createElement("p");
    description.className = "cloud-tournament-description";
    description.textContent = listing.description;
    content.append(description);
  }
  listingEditPreview.replaceChildren(card);
}

async function saveTournamentListingEdits(event) {
  event.preventDefault();
  if (!editingTournamentListing || !signedInUser || !canManageTournaments()) {
    listingEditStatus.textContent = "You no longer have permission to edit this tournament.";
    return;
  }
  const name = listingEditNameInput.value.trim();
  const date = listingEditDateInput.value;
  const location = listingEditLocationInput.value.trim();
  const game = listingEditGameInput.value;
  const description = listingEditDescriptionInput.value.trim();
  const bannerPosition = { ...editingTournamentPosition };
  if (!name || name.length > 80 || !date || !location || location.length > 120 ||
    description.length > 500 || !Object.prototype.hasOwnProperty.call(tournamentArtworkPaths, game)) {
    listingEditStatus.textContent = "Enter a valid name, date, location, game, and description.";
    return;
  }
  if (!Number.isInteger(bannerPosition.x) || bannerPosition.x < 0 || bannerPosition.x > 100 ||
    !Number.isInteger(bannerPosition.y) || bannerPosition.y < 0 || bannerPosition.y > 100 ||
    !Number.isInteger(bannerPosition.zoom) || bannerPosition.zoom < minArtworkZoom ||
    bannerPosition.zoom > maxArtworkZoom) {
    listingEditStatus.textContent = "Choose a valid banner position.";
    return;
  }
  listingEditSaveButton.disabled = true;
  listingEditCancelButton.disabled = true;
  listingEditStatus.textContent = "Saving tournament details…";
  const listing = editingTournamentListing;
  const update = {
    name,
    date,
    location,
    game,
    description,
    bannerPosition,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
  if (listing.state) {
    update["state.name"] = name;
    update["state.date"] = date;
    update["state.location"] = location;
    update["state.game"] = game;
  }
  try {
    await firestore.collection("tournaments").doc(listing.id).update(update);
    const updatedListing = {
      ...listing,
      name,
      date,
      location,
      game,
      description,
      bannerPosition
    };
    if (listing.state) {
      updatedListing.state = {
        ...listing.state,
        name,
        date,
        location,
        game
      };
    }
    cloudTournamentRecords.set(listing.id, updatedListing);
    renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
    listingStatus.textContent = "Tournament details updated.";
    listingStatus.hidden = false;
    tournamentListingEditor.close();
  } catch (error) {
    console.error("Could not update tournament details.", error);
    listingEditStatus.textContent = "Could not save tournament details: " + error.message;
  } finally {
    listingEditSaveButton.disabled = false;
    listingEditCancelButton.disabled = false;
  }
}

function openCloudTournamentDetails(listing) {
  if (listing.status === "active" && listing.state) {
    watchCloudTournament(listing.id, canManageTournaments());
    return;
  }
  openListingDetailsId = listing.id;
  currentTournamentsPanel.hidden = true;
  createTournamentPanel.hidden = true;
  pastTournamentsPanel.hidden = true;
  adminUsersPanel.hidden = true;
  listingStatus.hidden = true;
  renderCloudListingDetails(listing);
}

function renderCloudListingDetails(listing) {
  cloudListingDetails.hidden = false;
  listingDetailName.textContent = listing.name || "Untitled tournament";
  listingDetailMeta.textContent = [
    listing.date || "Date not set",
    listing.location || "Location not set",
    listing.game || "Other",
    listing.registrations.length + " registered"
  ].join(" · ");
  listingDetailStatus.textContent = listing.status === "registration"
    ? "Registration open"
    : listing.status === "active" ? "Tournament in progress" : listing.status;
  listingDetailPlayers.replaceChildren();
  if (listing.registrations.length) {
    listing.registrations.forEach(registration => {
      const player = document.createElement("p");
      player.className = "cloud-detail-player";
      player.textContent = registration.displayName || "Player";
      listingDetailPlayers.append(player);
    });
  } else {
    listingDetailPlayers.append(createDashboardEmptyState("No players registered yet."));
  }
  listingDetailActions.replaceChildren();
  const currentRegistration = signedInUser && listing.registrations
    .some(registration => registration.uid === signedInUser.uid);
  if (listing.status === "registration" && canRegisterForTournaments() && !currentRegistration) {
    const registerButton = document.createElement("button");
    registerButton.type = "button";
    registerButton.textContent = "Register";
    registerButton.addEventListener("click", () => registerForTournament(listing));
    listingDetailActions.append(registerButton);
  } else if (currentRegistration) {
    const registered = document.createElement("span");
    registered.className = "cloud-detail-registered";
    registered.textContent = "You are registered";
    listingDetailActions.append(registered);
  }
  if (listing.status === "registration" && canManageTournaments()) {
    const startButton = document.createElement("button");
    startButton.type = "button";
    startButton.className = "secondary";
    startButton.textContent = "Start tournament";
    startButton.disabled = listing.registrations.length < 2;
    startButton.addEventListener("click", () => {
      startTournament({
        name: listing.name,
        date: listing.date,
        location: listing.location || "",
        game: listing.game || "Other",
        playerNames: uniqueRegistrationNames(listing.registrations),
        playerUids: listing.registrations.map(registration => registration.uid || null),
        playerPhotoURLs: listing.registrations.map(registration => registration.photoURL || null),
        cloudId: listing.id
      });
    });
    listingDetailActions.append(startButton);
  } else if (listing.status === "active" && listing.state) {
    const bracketButton = document.createElement("button");
    bracketButton.type = "button";
    bracketButton.textContent = "View live bracket";
    bracketButton.addEventListener("click", () =>
      watchCloudTournament(listing.id, canManageTournaments())
    );
    listingDetailActions.append(bracketButton);
  }
  listingDetailFeedback.textContent = "";
}

async function registerForTournament(listing) {
  if (!signedInUser || !canRegisterForTournaments()) {
    listingDetailFeedback.textContent = "Sign in with a participant account to register.";
    return;
  }
  try {
    const profile = await firestore.collection("users").doc(signedInUser.uid).get();
    const profileData = profile.exists ? profile.data() : {};
    const displayName = profileData.displayName
      ? profileData.displayName
      : signedInUser.email;
    const photoURL = profileData.photoURL || null;
    await firestore.collection("tournaments").doc(listing.id)
      .collection("registrations").doc(signedInUser.uid).set({
        uid: signedInUser.uid,
        displayName,
        photoURL,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    listing.registrations = listing.registrations.filter(
      registration => registration.uid !== signedInUser.uid
    ).concat({ uid: signedInUser.uid, displayName, photoURL });
    renderCloudListingDetails(listing);
    listingDetailFeedback.textContent = "Registration saved for " + listing.name + ".";
  } catch (error) {
    console.error("Could not register for tournament.", error);
    listingDetailFeedback.textContent = "Could not register: " + error.message;
  }
}

async function createTournamentListing() {
  const name = document.querySelector("#listing-name").value.trim();
  const date = document.querySelector("#listing-date").value;
  const location = listingLocationInput.value.trim();
  const game = listingGameInput.value;
  const description = listingDescriptionInput.value.trim();
  if (!name || !date || !location || description.length > 500) {
    listingStatus.textContent = "Enter a tournament name, date, location, and a description under 500 characters.";
    return;
  }
  if (!canManageTournaments() || !signedInUser) {
    listingStatus.textContent = "Only approved accounts can create tournament listings.";
    return;
  }
  try {
    await firestore.collection("tournaments").add({
      name,
      date,
      location,
      game,
      description,
      status: "registration",
      createdBy: signedInUser.uid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    document.querySelector("#listing-name").value = "";
    listingLocationInput.value = "";
    listingDescriptionInput.value = "";
    listingStatus.textContent = "Tournament listing created.";
    selectDashboardTab("current");
  } catch (error) {
    console.error("Could not create tournament listing.", error);
    listingStatus.textContent = "Could not create listing: " + error.message;
  }
}

async function saveTournamentArtworkPosition() {
  if (!firestore || !signedInUser || signedInRole !== "admin") {
    artworkSettingsStatus.textContent = "Only an administrator can save artwork framing.";
    return;
  }
  const game = artworkGameInput.value;
  const positions = normalizeTournamentArtworkPositions(tournamentArtworkPositions);
  positions[game] = { ...artworkEditorPosition };
  saveArtworkPositionButton.disabled = true;
  artworkSettingsStatus.textContent = "Saving image framing…";
  try {
    await firestore.collection("settings").doc("tournamentArtwork").set({
      positions
    });
    tournamentArtworkPositions = positions;
    loadTournamentArtworkEditorPosition();
    renderCloudTournamentListings(Array.from(cloudTournamentRecords.values()));
    artworkSettingsStatus.textContent = "Saved. Players will now see this image framing.";
  } catch (error) {
    console.error("Could not save tournament artwork framing.", error);
    artworkSettingsStatus.textContent = "Could not save image framing: " + error.message;
  } finally {
    saveArtworkPositionButton.disabled = false;
  }
}

async function watchCloudTournament(id, allowEditing) {
  if (!firestore || !signedInUser) {
    accountStatus.textContent = "Sign in to view tournament details.";
    return;
  }
  openListingDetailsId = null;
  cloudListingDetails.hidden = true;
  listingStatus.hidden = false;
  if (cloudTournamentUnsubscribe) cloudTournamentUnsubscribe();
  cloudTournamentId = id;
  cloudTournamentCompleted = false;
  let lastAppliedTournamentSignature = null;
  const documentRef = firestore.collection("tournaments").doc(id);
  cloudTournamentUnsubscribe = documentRef.onSnapshot(snapshot => {
    if (!snapshot.exists) {
      listingStatus.textContent = "This tournament is no longer available.";
      return;
    }
    const data = snapshot.data();
    if (!data.state) {
      listingStatus.textContent = "The tournament has not started yet.";
      return;
    }
    const tournamentSignature = JSON.stringify({
      name: data.name,
      date: data.date,
      location: data.location,
      game: data.game,
      status: data.status,
      state: data.state
    });
    if (tournamentSignature === lastAppliedTournamentSignature) {
      applySharedTimerState(data.timer);
      return;
    }
    try {
      const canEditThisTournament = Boolean(
        allowEditing && data.status === "active" && canManageTournaments()
      );
      applyCloudTournamentState(data, canEditThisTournament);
      lastAppliedTournamentSignature = tournamentSignature;
      applySharedTimerState(data.timer);
      listingStatus.textContent = "";
    } catch (error) {
      console.error("Could not display the online tournament.", error);
      listingStatus.textContent = "Could not display tournament: " + error.message;
    }
  }, error => {
    console.error("Could not watch online tournament.", error);
    listingStatus.textContent = "Could not watch tournament: " + error.message;
  });
}

function initializeCloud() {
  if (!cloudConfigured) {
    authStateReady = true;
    cloudStatus.textContent = "Local-only mode: configure Firebase to enable accounts, shared tournaments, and live standings.";
    updateAccessControls();
    return;
  }
  if (!window.firebase || !firebase.initializeApp) {
    authStateReady = true;
    accountPanel.hidden = false;
    cloudStatus.textContent = "Firebase SDK did not load. Check the network connection and reload.";
    cloudTournamentPanel.hidden = true;
    authControls.hidden = true;
    return;
  }
  try {
    accountStatus.textContent = "Checking sign-in…";
    firebase.initializeApp(firebaseConfig);
    firebaseAuth = firebase.auth();
    firestore = firebase.firestore();
    cloudStatus.textContent = "Online tournament service connected.";
    firebaseAuth.onAuthStateChanged(user => {
      authStateReady = true;
      signedInUser = user;
      signedInProfile = null;
      signedInRole = "viewer";
      if (userProfileUnsubscribe) {
        userProfileUnsubscribe();
        userProfileUnsubscribe = null;
      }
      if (!user) {
        openListingDetailsId = null;
        cloudListingDetails.hidden = true;
        listingStatus.hidden = false;
        if (cloudTournamentId) returnToTournaments();
        else {
          profilePage.hidden = true;
          setupScreen.hidden = false;
          tournament.hidden = true;
        }
        accountStatus.textContent = "Sign in to see published tournaments.";
        updateAccessControls();
        return;
      }
      accountStatus.textContent = "Checking your account access…";
      updateAccessControls();
      const profileRef = firestore.collection("users").doc(user.uid);
      userProfileUnsubscribe = profileRef.onSnapshot(async profileSnapshot => {
        try {
          if (!profileSnapshot.exists) {
            signedInProfile = null;
            signedInRole = "viewer";
            accountStatus.textContent = "This account has no access profile. Contact an administrator.";
            updateAccessControls();
            return;
          }
          const profile = profileSnapshot.data();
          signedInProfile = profile;
          signedInRole = profile.role || "user";
          accountStatus.textContent = "Signed in. Access level: " + signedInRole + ".";
          updateAccessControls();
          if (swissRounds.length) renderSwissBracket();
          if (cutRounds.length) renderCut();
        } catch (error) {
          console.error("Could not load the account profile.", error);
          accountStatus.textContent = "Could not load account permissions: " + error.message;
        }
      }, error => {
        console.error("Could not watch the account profile.", error);
        accountStatus.textContent = "Could not load account permissions: " + error.message;
      });
      updateAccessControls();
    });
    updateAccessControls();
  } catch (error) {
    console.error("Could not initialize Firebase.", error);
    authStateReady = true;
    accountPanel.hidden = false;
    cloudStatus.textContent = "Could not initialize Firebase: " + error.message;
    authControls.hidden = true;
  }
}

function setAccountMode(mode) {
  accountMode = mode;
  const creatingAccount = mode === "create-account";
  clearAuthFeedback();
  accountNameField.hidden = !creatingAccount;
  accountNameInput.required = creatingAccount;
  accountPasswordInput.minLength = creatingAccount ? 6 : 0;
  accountPasswordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
  passwordHelp.hidden = !creatingAccount;
  resetPasswordButton.hidden = creatingAccount;
  authSubmitButton.textContent = creatingAccount ? "Create account" : "Sign in";
  signInTab.setAttribute("aria-pressed", String(!creatingAccount));
  createAccountTab.setAttribute("aria-pressed", String(creatingAccount));
  accountStatus.textContent = "";
  if (!signedInUser) {
    accountHeading.textContent = creatingAccount ? "Create your player account" : "Your tournament hub";
    accountDescription.textContent = creatingAccount
      ? "Create an account to register for tournaments."
      : "Sign in to browse tournaments and standings. Player accounts can register; viewers are read-only.";
  }
}

function showAuthFeedback(message, type) {
  authFeedback.textContent = message;
  authFeedback.classList.toggle("is-error", type === "error");
  authFeedback.classList.toggle("is-success", type === "success");
  authFeedback.hidden = !message;
  authFeedback.dataset.label = accountMode === "create-account"
    ? "Account creation problem"
    : "Sign-in problem";
  authFeedback.setAttribute("role", type === "error" ? "alert" : "status");
  authFeedback.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
}

function clearAuthFeedback() {
  authFeedback.textContent = "";
  authFeedback.classList.remove("is-error", "is-success");
  authFeedback.hidden = true;
  delete authFeedback.dataset.label;
  authFeedback.setAttribute("role", "alert");
  authFeedback.setAttribute("aria-live", "assertive");
}

function authErrorMessage(error) {
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Sign in instead.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/too-many-requests": "Too many attempts. Wait a little and try again.",
    "auth/weak-password": "Choose a password with at least 6 characters.",
    "auth/user-disabled": "This account has been disabled. Contact an administrator.",
    "auth/user-not-found": "No account was found for that email.",
    "auth/wrong-password": "Email or password is incorrect."
  };
  return messages[error.code] || error.message;
}

signInTab.addEventListener("click", () => setAccountMode("sign-in"));
createAccountTab.addEventListener("click", () => setAccountMode("create-account"));

accountForm.addEventListener("submit", async event => {
  event.preventDefault();
  clearAuthFeedback();
  if (!firebaseAuth) {
    showAuthFeedback("Firebase Authentication is unavailable. Check your connection and reload.", "error");
    return;
  }
  const email = accountEmailInput.value.trim();
  const creatingAccount = accountMode === "create-account";
  authSubmitButton.disabled = true;
  authSubmitButton.textContent = creatingAccount ? "Creating account…" : "Signing in…";
  try {
    if (creatingAccount) {
      const displayName = accountNameInput.value.trim();
      const credential = await firebaseAuth.createUserWithEmailAndPassword(email, accountPasswordInput.value);
      await credential.user.updateProfile({ displayName });
      await firestore.collection("users").doc(credential.user.uid).set({
        email: credential.user.email,
        displayName,
        role: "user",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      accountStatus.textContent = "Account created. You can now browse and register for tournaments.";
    } else {
      await firebaseAuth.signInWithEmailAndPassword(email, accountPasswordInput.value);
      accountStatus.textContent = "Signed in. Loading your tournament access…";
    }
  } catch (error) {
    console.error(creatingAccount ? "Account creation failed." : "Sign in failed.", error);
    accountStatus.textContent = "";
    showAuthFeedback(authErrorMessage(error), "error");
  } finally {
    authSubmitButton.disabled = false;
    authSubmitButton.textContent = creatingAccount ? "Create account" : "Sign in";
  }
});

[accountEmailInput, accountPasswordInput, accountNameInput].forEach(input => {
  input.addEventListener("input", clearAuthFeedback);
});

resetPasswordButton.addEventListener("click", async () => {
  const email = accountEmailInput.value.trim();
  if (!email) {
    showAuthFeedback("Enter your email address first.", "error");
    accountEmailInput.focus();
    return;
  }
  if (!firebaseAuth) {
    showAuthFeedback("Firebase Authentication is unavailable. Check your connection and reload.", "error");
    return;
  }
  resetPasswordButton.disabled = true;
  clearAuthFeedback();
  try {
    await firebaseAuth.sendPasswordResetEmail(email);
    showAuthFeedback("Password reset instructions were sent if an account exists for that email.", "success");
  } catch (error) {
    console.error("Could not send password reset email.", error);
    showAuthFeedback(authErrorMessage(error), "error");
  } finally {
    resetPasswordButton.disabled = false;
  }
});

async function saveProfilePicture(photoURL, successMessage) {
  if (!signedInUser || !firestore) {
    profilePictureStatus.textContent = "Sign in to update your profile picture.";
    return;
  }
  const isPreset = avatarPresets.some(preset => preset.value === photoURL);
  const isSecureUrl = typeof photoURL === "string" &&
    photoURL.length < 2048 && /^https:\/\//i.test(photoURL);
  if (photoURL !== null && !isPreset && !isSecureUrl) {
    profilePictureStatus.textContent = "Choose a preset or enter a valid HTTPS image URL.";
    return;
  }

  const presetButtons = Array.from(profileAvatarPresets.querySelectorAll("button"));
  presetButtons.forEach(button => { button.disabled = true; });
  removeProfilePhotoButton.disabled = true;
  profilePhotoUrlInput.disabled = true;
  profilePhotoUrlForm.querySelector('button[type="submit"]').disabled = true;
  profilePictureStatus.textContent = "Saving profile picture…";
  try {
    await firestore.collection("users").doc(signedInUser.uid).update({ photoURL });
    signedInProfile = { ...(signedInProfile || {}), photoURL };
    const displayName = signedInProfile.displayName || signedInUser.displayName || "Tournament player";
    setProfileImage(accountPhoto, photoURL, "Your profile picture");
    setProfileImage(
      menuProfilePhoto,
      photoURL,
      photoURL ? "Open " + displayName + "'s profile" : "Open profile"
    );
    setProfileImage(mobileProfilePhoto, photoURL, "");
    removeProfilePhotoButton.hidden = !photoURL;
    profilePhotoUrlInput.value = isSecureUrl ? photoURL : "";
    profileAvatarPresets.querySelectorAll(".avatar-preset").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.photoValue === photoURL));
    });
    profilePictureStatus.textContent = successMessage;
  } catch (error) {
    console.error("Could not update profile picture.", error);
    profilePictureStatus.textContent = "Could not update profile picture: " + error.message;
  } finally {
    presetButtons.forEach(button => { button.disabled = false; });
    removeProfilePhotoButton.disabled = false;
    profilePhotoUrlInput.disabled = false;
    profilePhotoUrlForm.querySelector('button[type="submit"]').disabled = false;
  }
}

profilePhotoUrlForm.addEventListener("submit", event => {
  event.preventDefault();
  const value = profilePhotoUrlInput.value.trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(value);
  } catch (error) {
    profilePictureStatus.textContent = "Enter a valid HTTPS image URL.";
    return;
  }
  if (parsedUrl.protocol !== "https:" || value.length >= 2048) {
    profilePictureStatus.textContent = "Use an HTTPS image URL shorter than 2048 characters.";
    return;
  }
  saveProfilePicture(value, "Image URL saved.");
});

removeProfilePhotoButton.addEventListener("click", () =>
  saveProfilePicture(null, "Default avatar restored.")
);

window.addEventListener("resize", refreshVisibleArtworkPositions);

document.querySelector("#sign-out-button").addEventListener("click", async () => {
  try {
    await firebaseAuth.signOut();
  } catch (error) {
    console.error("Sign out failed.", error);
    accountStatus.textContent = "Sign out failed: " + error.message;
  }
});

document.querySelector("#create-listing-button").addEventListener("click", createTournamentListing);
tournamentListingEditorForm.addEventListener("submit", saveTournamentListingEdits);
listingEditCancelButton.addEventListener("click", () => tournamentListingEditor.close());
tournamentListingEditor.addEventListener("close", () => {
  editingTournamentListing = null;
  editingTournamentPosition = { x: 50, y: 50, zoom: 100 };
  listingEditPreview.replaceChildren();
});
tournamentListingEditor.addEventListener("cancel", event => {
  if (listingEditSaveButton.disabled) event.preventDefault();
});
[
  listingEditNameInput,
  listingEditDateInput,
  listingEditLocationInput,
  listingEditDescriptionInput,
].forEach(input => input.addEventListener("input", renderTournamentListingEditorPreview));
listingEditGameInput.addEventListener("change", renderTournamentListingEditorPreview);
listingEditZoomOutButton.addEventListener("click", () =>
  adjustArtworkZoom(editingTournamentPosition, -artworkZoomStep, listingEditPreview,
    listingEditPositionValue, listingEditZoomValue)
);
listingEditZoomInButton.addEventListener("click", () =>
  adjustArtworkZoom(editingTournamentPosition, artworkZoomStep, listingEditPreview,
    listingEditPositionValue, listingEditZoomValue)
);
artworkGameInput.addEventListener("change", loadTournamentArtworkEditorPosition);
artworkZoomOutButton.addEventListener("click", () =>
  adjustArtworkZoom(artworkEditorPosition, -artworkZoomStep, artworkPreview,
    artworkPositionValue, artworkZoomValue)
);
artworkZoomInButton.addEventListener("click", () =>
  adjustArtworkZoom(artworkEditorPosition, artworkZoomStep, artworkPreview,
    artworkPositionValue, artworkZoomValue)
);
saveArtworkPositionButton.addEventListener("click", saveTournamentArtworkPosition);
renderTournamentArtworkPreview();

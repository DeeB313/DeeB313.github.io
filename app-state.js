// DOM references and shared application state.

const setupScreen = document.querySelector("#setup-screen");
const tournament = document.querySelector("#tournament");
const namesInput = document.querySelector("#player-names");
const tournamentNameInput = document.querySelector("#tournament-name");
const tournamentDateInput = document.querySelector("#tournament-date");
const setupError = document.querySelector("#setup-error");
const newEventTab = document.querySelector("#new-event-tab");
const pastEventsTab = document.querySelector("#past-events-tab");
const newEventPanel = document.querySelector("#new-event-panel");
const pastEventsPanel = document.querySelector("#past-events-panel");
const resultsFolderStatus = document.querySelector("#results-folder-status");
const chooseResultsFolderButton = document.querySelector("#choose-results-folder-button");
const chooseResultsFolderTournamentButton = document.querySelector("#choose-results-folder-tournament");
const pastEventCards = document.querySelector("#past-event-cards");
const historyStatus = document.querySelector("#history-status");
const activeTournamentName = document.querySelector("#active-tournament-name");
const activeTournamentDate = document.querySelector("#active-tournament-date");
const tournamentSaveStatus = document.querySelector("#tournament-save-status");
const saveResultsButton = document.querySelector("#save-results-button");
const backToTournamentsButton = document.querySelector("#back-to-tournaments-button");
const directoryDatabaseName = "swiss-bracket-directory-access";
const directoryObjectStoreName = "settings";
const directoryHandleKey = "tournament-results";
const swissBracket = document.querySelector("#swiss-bracket");
const swissCurrent = document.querySelector("#swiss-current");
const swissStatus = document.querySelector("#swiss-status");
const undoRoundButton = document.querySelector("#undo-round-button");
const nextRoundButton = document.querySelector("#next-round-button");
const finalizeButton = document.querySelector("#finalize-button");
const cutSetup = document.querySelector("#cut-setup");
const cutSizeInput = document.querySelector("#cut-size");
const cutError = document.querySelector("#cut-error");
const cutCard = document.querySelector("#cut-card");
const cutBracket = document.querySelector("#cut-bracket");
const cutCurrent = document.querySelector("#cut-current");
const cutActions = document.querySelector("#cut-actions");
const championElement = document.querySelector("#champion");
const standingsElement = document.querySelector("#standings");
const standingsRound = document.querySelector("#standings-round");
const openBracketFromStandingsButton = document.querySelector("#open-bracket-from-standings");
const bracketTab = document.querySelector("#bracket-tab");
const standingsTab = document.querySelector("#standings-tab");
const bracketPanel = document.querySelector("#bracket-panel");
const standingsPanel = document.querySelector("#standings-panel");
const previewButton = document.querySelector("#preview-bracket-button");
const previewModal = document.querySelector("#bracket-preview");
const previewImage = document.querySelector("#preview-image");
const previewStatus = document.querySelector("#preview-status");
const copyImageButton = document.querySelector("#copy-bracket-image-button");
const timerDisplay = document.querySelector("#timer-display");
const timerToggle = document.querySelector("#timer-toggle");
const timerResetButton = document.querySelector("#timer-reset");
const timerSyncStatus = document.querySelector("#timer-sync-status");
const themeToggle = document.querySelector("#theme-toggle");
const cloudStatus = document.querySelector("#cloud-status");
const accountStatus = document.querySelector("#account-status");
const accountPanel = document.querySelector("#account-panel");
const listingStatus = document.querySelector("#listing-status");
const siteHeader = document.querySelector("#site-header");
const siteNavigation = document.querySelector("#site-navigation");
const mobileMenuToggle = document.querySelector("#mobile-menu-toggle");
const profileMenuButton = document.querySelector("#profile-menu-button");
const menuProfilePhoto = document.querySelector("#menu-profile-photo");
const mobileProfileLink = document.querySelector("#mobile-profile-link");
const mobileProfilePhoto = document.querySelector("#mobile-profile-photo");
const profilePage = document.querySelector("#profile-page");
const closeProfilePageButton = document.querySelector("#close-profile-page");
const profileDetailsForm = document.querySelector("#profile-details-form");
const profileDisplayNameInput = document.querySelector("#profile-display-name");
const profileDetailsStatus = document.querySelector("#profile-details-status");
const accountHeading = document.querySelector("#account-heading");
const accountDescription = document.querySelector("#account-description");
const authControls = document.querySelector("#auth-controls");
const signedInControls = document.querySelector("#signed-in-controls");
const accountPhoto = document.querySelector("#account-photo");
const accountDisplayName = document.querySelector("#account-display-name");
const accountIdentity = document.querySelector("#account-identity");
const accountRole = document.querySelector("#account-role");
const removeProfilePhotoButton = document.querySelector("#remove-profile-photo-button");
const profilePictureStatus = document.querySelector("#profile-picture-status");
const profileAvatarPresets = document.querySelector("#avatar-presets");
const profilePhotoUrlForm = document.querySelector("#profile-photo-url-form");
const profilePhotoUrlInput = document.querySelector("#profile-photo-url");
const accountForm = document.querySelector("#account-form");
const accountNameField = document.querySelector("#account-name-field");
const accountNameInput = document.querySelector("#account-name");
const accountEmailInput = document.querySelector("#account-email");
const accountPasswordInput = document.querySelector("#account-password");
const authSubmitButton = document.querySelector("#auth-submit-button");
const authFeedback = document.querySelector("#auth-feedback");
const passwordHelp = document.querySelector("#password-help");
const resetPasswordButton = document.querySelector("#reset-password-button");
const signInTab = document.querySelector("#sign-in-tab");
const createAccountTab = document.querySelector("#create-account-tab");
const cloudTournamentPanel = document.querySelector("#cloud-tournament-panel");
const cloudTournamentList = document.querySelector("#cloud-tournament-list");
const pastCloudTournamentList = document.querySelector("#past-cloud-tournament-list");
const cloudListingDetails = document.querySelector("#cloud-listing-details");
const listingDetailName = document.querySelector("#listing-detail-name");
const listingDetailMeta = document.querySelector("#listing-detail-meta");
const listingDetailStatus = document.querySelector("#listing-detail-status");
const listingDetailPlayers = document.querySelector("#listing-detail-players");
const listingDetailActions = document.querySelector("#listing-detail-actions");
const listingDetailFeedback = document.querySelector("#listing-detail-feedback");
const createListingForm = document.querySelector("#create-listing-form");
const listingGameInput = document.querySelector("#listing-game");
const listingLocationInput = document.querySelector("#listing-location");
const adminUsersPanel = document.querySelector("#manage-users-panel");
const userApprovalList = document.querySelector("#user-approval-list");
const adminUserCount = document.querySelector("#admin-user-count");
const currentTournamentsTab = document.querySelector("#current-tournaments-tab");
const createTournamentTab = document.querySelector("#create-tournament-tab");
const pastTournamentsTab = document.querySelector("#past-tournaments-tab");
const manageUsersTab = document.querySelector("#manage-users-tab");
const currentTournamentsPanel = document.querySelector("#current-tournaments-panel");
const createTournamentPanel = document.querySelector("#create-tournament-panel");
const pastTournamentsPanel = document.querySelector("#past-tournaments-panel");
const firebaseConfig = window.FIREBASE_CONFIG;
const cloudConfigured = Boolean(firebaseConfig && firebaseConfig.apiKey &&
  firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId &&
  !String(firebaseConfig.apiKey).includes("REPLACE"));
let authStateReady = !cloudConfigured;
const defaultProfilePicture = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
  '<rect width="128" height="128" rx="64" fill="#dce6fa"/>' +
  '<circle cx="64" cy="47" r="24" fill="#7185a8"/>' +
  '<path d="M20 120c3-27 21-42 44-42s41 15 44 42" fill="#7185a8"/>' +
  '</svg>'
);
const avatarPresets = [
  { id: "ocean", label: "Ocean", background: "#dbeafe", foreground: "#2563eb", accent: "#93c5fd" },
  { id: "violet", label: "Violet", background: "#ede9fe", foreground: "#6d28d9", accent: "#c4b5fd" },
  { id: "mint", label: "Mint", background: "#d1fae5", foreground: "#047857", accent: "#6ee7b7" },
  { id: "sunset", label: "Sunset", background: "#ffedd5", foreground: "#c2410c", accent: "#fdba74" },
  { id: "rose", label: "Rose", background: "#ffe4e6", foreground: "#be123c", accent: "#fda4af" },
  { id: "slate", label: "Slate", background: "#e2e8f0", foreground: "#475569", accent: "#94a3b8" }
];

let players = [];
let swissRounds = [];
let cutRounds = [];
let finalized = false;
let tournamentId = null;
let tournamentName = "";
let tournamentDate = "";
let tournamentLocation = "";
let tournamentGame = "Other";
let currentTournamentRecord = null;
let tournamentSaved = false;
let tournamentSaving = false;
let viewingSavedTournament = false;
let resultsDirectoryHandle = null;
const maxTimerSeconds = 24 * 60 * 60;
let timerDuration = 20 * 60 * 1000;
let timerRemaining = timerDuration;
let timerStartedAt = null;
let timerEditing = false;
let timerEditInitialValue = "";
let timerSharedTournamentId = null;
let previewImageUrl = null;
let bracketImageBlob = null;
let firebaseAuth = null;
let firestore = null;
let signedInUser = null;
let signedInProfile = null;
let signedInRole = "viewer";
let tournamentListingsUnsubscribe = null;
let registrationListeners = new Map();
let cloudTournamentRecords = new Map();
let userProfileUnsubscribe = null;
let adminUsersUnsubscribe = null;
let cloudTournamentUnsubscribe = null;
let cloudTournamentId = null;
let cloudTournamentCompleted = false;
let accountMode = "sign-in";
let activeDashboardTab = "current";
let openListingDetailsId = null;
let profilePageOpen = false;
let profileReturnToTournament = false;

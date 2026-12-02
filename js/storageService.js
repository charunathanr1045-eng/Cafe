(function (global) {
  "use strict";

  const APP_ID = "daybreak-cafe";
  const SCHEMA_VERSION = 1;
  const APP_INFO = { name: "Daybreak Cafe", version: "1.0.0", schemaVersion: SCHEMA_VERSION };
  const STORAGE_PREFIX = "daybreak_cafe_data_";
  const BACKUP_PREFIX = "daybreak_cafe_safety_backup_";
  const LEGACY_CLAIM_KEY = "daybreak_cafe_legacy_claimed";
  let activeUser = null;

  function storage() {
    try {
      return global.localStorage;
    } catch (error) {
      throw new Error("Browser storage is unavailable. Enable LocalStorage and try again.");
    }
  }

  function normalizeUser(user) {
    const id = String(user && (user.id || user.userId || user.sub) || "").trim();
    const email = String(user && user.email || "").trim();
    if (!id) throw new Error("The authenticated session did not provide a unique user ID; personal data was not loaded.");
    if (!email) throw new Error("The authenticated session did not provide an email address.");
    return { id: id, email: email };
  }

  function dataKey(userId) {
    const id = String(userId || "").trim();
    if (!id) throw new Error("A user ID is required to access personal data.");
    return STORAGE_PREFIX + encodeURIComponent(id);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function isSupportedApp(value) {
    return value === APP_ID || (isObject(value) && value.name === APP_INFO.name &&
      value.schemaVersion === SCHEMA_VERSION);
  }

  function maskAccountNumber(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const suffix = text.replace(/[\s-]/g, "").slice(-4);
    return "•••• " + suffix;
  }

  function sanitizeWorkspaceData(data) {
    const clean = clone(data);
    clean.staff = clean.staff.map(function (member) {
      const safe = Object.assign({}, member, {
        accountNumber: maskAccountNumber(member.accountNumber || member.bank)
      });
      delete safe.bank;
      return safe;
    });
    return clean;
  }

  function stateFromBackup(backup) {
    return backup && (backup.data || backup.state);
  }

  function validateState(state) {
    if (!isObject(state) ||
        !isObject(state.owner) ||
        !isObject(state.cafe) ||
        !Array.isArray(state.staff) ||
        !Array.isArray(state.branches) ||
        !isObject(state.attendance)) {
      throw new Error("The backup is missing valid owner, café, branch, staff, or attendance data.");
    }
    state.staff.forEach(function (member) {
      if (!isObject(member) || typeof member.id !== "string" || !member.id.trim() ||
          typeof member.name !== "string" || !member.name.trim()) {
        throw new Error("The backup contains an invalid staff profile.");
      }
    });
    return true;
  }

  function readRecord(userId) {
    let raw;
    try {
      raw = storage().getItem(dataKey(userId));
    } catch (error) {
      throw new Error("Saved workspace data could not be read from browser storage.");
    }
    if (raw === null) return null;
    let record;
    try {
      record = JSON.parse(raw);
    } catch (error) {
      throw new Error("Saved workspace data is corrupted. Export or recover a backup before changing it.");
    }
    if (!isObject(record) || !isSupportedApp(record.app) || record.schemaVersion !== SCHEMA_VERSION ||
        !isObject(record.user) || record.user.id !== String(userId) || !isObject(record.data)) {
      throw new Error("Saved workspace data has an unsupported or invalid structure.");
    }
    validateState(record.data);
    const safeData = sanitizeWorkspaceData(record.data);
    if (JSON.stringify(record.data) !== JSON.stringify(safeData)) {
      record.data = safeData;
      record.updatedAt = new Date().toISOString();
      try {
        storage().setItem(dataKey(userId), JSON.stringify(record));
      } catch (error) {
        throw new Error("Sensitive bank details could not be removed from old local data. Export a backup and clear browser storage before continuing.");
      }
    }
    return record;
  }

  function makeRecord(user, data, createdAt) {
    const now = new Date().toISOString();
    return {
      app: clone(APP_INFO),
      schemaVersion: SCHEMA_VERSION,
      user: { id: user.id, email: user.email },
      createdAt: createdAt || now,
      updatedAt: now,
      data: sanitizeWorkspaceData(data)
    };
  }

  function getCurrentUser() {
    return activeUser ? clone(activeUser) : null;
  }

  function requireActiveUser() {
    if (!activeUser) throw new Error("Sign in before accessing personal workspace data.");
    return activeUser;
  }

  function currentRecord() {
    const user = requireActiveUser();
    const record = readRecord(user.id);
    return record;
  }

  function backupCurrentRecord(record, suffix) {
    const backupKey = BACKUP_PREFIX + encodeURIComponent(record.user.id) + "_" +
      Date.now() + (suffix ? "_" + suffix : "");
    try {
      storage().setItem(backupKey, JSON.stringify(record));
    } catch (error) {
      throw new Error("A safety backup could not be created, so the existing data was left unchanged. Check available browser storage.");
    }
  }

  function validateUserData(backup, user) {
    const expectedUser = normalizeUser(user || requireActiveUser());
    if (!isObject(backup) || !isSupportedApp(backup.app) || backup.schemaVersion !== SCHEMA_VERSION) {
      throw new Error("This is not a supported Daybreak Café JSON backup.");
    }
    if (!isObject(backup.user) || String(backup.user.id || "") !== expectedUser.id) {
      throw new Error("This backup belongs to a different authenticated account.");
    }
    const backupEmail = String(backup.user.email || "").trim().toLowerCase();
    if (!backupEmail || backupEmail !== expectedUser.email.toLowerCase()) {
      throw new Error("The backup email does not match the currently authenticated account.");
    }
    validateState(stateFromBackup(backup));
    return true;
  }

  function initializeUserStorage(user) {
    const identity = normalizeUser(user);
    const record = readRecord(identity.id);
    activeUser = identity;
    if (record && record.user.email.toLowerCase() !== identity.email.toLowerCase()) {
      record.user.email = identity.email;
      record.updatedAt = new Date().toISOString();
      try {
        storage().setItem(dataKey(identity.id), JSON.stringify(record));
      } catch (error) {
        throw new Error("The authenticated email could not be updated in local workspace data.");
      }
    }
    return record ? clone(record) : null;
  }

  function getCurrentUserData() {
    const record = currentRecord();
    return record ? clone(record) : null;
  }

  function getUserData(userId) {
    const identity = requireActiveUser();
    if (String(userId) !== identity.id) {
      throw new Error("Access to another account's personal data is not allowed.");
    }
    const record = readRecord(identity.id);
    return record ? clone(record) : null;
  }

  function saveUserData(data) {
    const user = requireActiveUser();
    validateState(data);
    const store = storage();
    const previous = readRecord(user.id);
    const safeData = sanitizeWorkspaceData(data);
    const dataJson = JSON.stringify(safeData);
    if (previous && JSON.stringify(previous.data) === dataJson) return clone(previous);
    const record = makeRecord(user, safeData, previous && previous.createdAt);
    try {
      store.setItem(dataKey(user.id), JSON.stringify(record));
    } catch (error) {
      throw new Error("Workspace data could not be saved to browser storage. Storage may be full or disabled.");
    }
    return clone(record);
  }

  function updateUserData(updates) {
    const record = currentRecord();
    if (!record) throw new Error("There is no saved workspace data to update.");
    if (!isObject(updates)) throw new Error("Workspace updates must be a JSON object.");
    const merged = Object.assign({}, record.data, clone(updates));
    return saveUserData(merged);
  }

  function clearCurrentUserData() {
    const user = requireActiveUser();
    const store = storage();
    const record = readRecord(user.id);
    if (record) backupCurrentRecord(record, "before-clear");
    try {
      store.removeItem(dataKey(user.id));
    } catch (error) {
      throw new Error("Workspace data could not be cleared from browser storage.");
    }
  }

  function exportUserData() {
    const record = currentRecord();
    if (!record) throw new Error("There is no saved workspace data to export.");
    return JSON.stringify(record, null, 2);
  }

  async function importUserData(jsonFile) {
    let backup = jsonFile;
    if (typeof global.File !== "undefined" && jsonFile instanceof global.File) {
      if (jsonFile.size > 20000000) throw new Error("Backup file is too large to import.");
      try {
        backup = JSON.parse(await jsonFile.text());
      } catch (error) {
        if (error instanceof SyntaxError) throw new Error("Backup file is not valid JSON.");
        throw error;
      }
    }
    const user = requireActiveUser();
    validateUserData(backup, user);
    const existing = readRecord(user.id);
    if (existing) backupCurrentRecord(existing, "before-import");
    const record = makeRecord(user, stateFromBackup(backup), existing && existing.createdAt);
    try {
      storage().setItem(dataKey(user.id), JSON.stringify(record));
    } catch (error) {
      throw new Error("Imported data could not be saved. Existing workspace data has been retained.");
    }
    return clone(record);
  }

  function isLegacyWorkspace(value) {
    const candidate = value && (value.data || value.state || value);
    return isObject(candidate) && isObject(candidate.owner) && isObject(candidate.cafe) &&
      Array.isArray(candidate.staff);
  }

  function legacyEntries() {
    const store = storage();
    if (store.getItem(LEGACY_CLAIM_KEY) === "1") return [];
    const matches = [];
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (!key || key.indexOf(STORAGE_PREFIX) === 0 || key.indexOf(BACKUP_PREFIX) === 0 ||
          key === LEGACY_CLAIM_KEY) continue;
      let value;
      try {
        value = JSON.parse(store.getItem(key));
      } catch (error) {
        continue;
      }
      if (isLegacyWorkspace(value)) matches.push({ key: key, data: clone(value.data || value.state || value) });
    }
    return matches;
  }

  function hasUnclaimedLegacyData() {
    return legacyEntries().length > 0;
  }

  function getLegacyData() {
    const entries = legacyEntries();
    if (!entries.length) throw new Error("No unclaimed legacy workspace data was found.");
    if (entries.length > 1) throw new Error("Multiple old browser data sets were found. No data was chosen automatically; export and import the correct set manually.");
    return entries[0].data;
  }

  function claimLegacyData(user, data) {
    const identity = normalizeUser(user);
    if (activeUser && activeUser.id !== identity.id) {
      throw new Error("The active account changed. Sign in again before migrating browser data.");
    }
    const store = storage();
    if (readRecord(identity.id)) throw new Error("This account already has saved workspace data. Importing legacy data would replace it, so no migration was performed.");
    validateState(data);
    const record = makeRecord(identity, data);
    try {
      store.setItem(dataKey(identity.id), JSON.stringify(record));
      const verified = readRecord(identity.id);
      if (!verified || JSON.stringify(verified.data) !== JSON.stringify(record.data)) {
        throw new Error("Migrated data did not pass read-back verification.");
      }
      store.setItem(LEGACY_CLAIM_KEY, "1");
    } catch (error) {
      try { store.removeItem(dataKey(identity.id)); } catch (removeError) { /* preserve the original storage error */ }
      throw new Error("Legacy data could not be migrated to browser storage. The original data was retained.");
    }
    activeUser = identity;
    return clone(record);
  }

  function deactivateUser() {
    activeUser = null;
  }

  function getStorageStatus() {
    try {
      storage();
      return { available: true, message: "" };
    } catch (error) {
      return { available: false, message: error.message };
    }
  }

  global.CafeStorage = {
    initializeUserStorage: initializeUserStorage,
    getCurrentUserData: getCurrentUserData,
    saveUserData: saveUserData,
    getUserData: getUserData,
    updateUserData: updateUserData,
    clearCurrentUserData: clearCurrentUserData,
    exportUserData: exportUserData,
    importUserData: importUserData,
    validateUserData: validateUserData,
    getActiveUser: getCurrentUser,
    getStorageStatus: getStorageStatus,
    deactivateUser: deactivateUser,
    hasUnclaimedLegacyData: hasUnclaimedLegacyData,
    getLegacyData: getLegacyData,
    claimLegacyData: claimLegacyData
  };
})(window);

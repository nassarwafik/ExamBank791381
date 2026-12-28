// H2-2 — what the browser tab kept of a session (sessionStorage; the token never goes to localStorage). Unverified until the server answers.

export function getStoredToken() {
  try {
    return sessionStorage.getItem("examBankBuilderToken") || "";
  }
  catch {
    return "";
  }
}

export function getStoredRole():
  "teacher" |
  "student" |
  "" {
  try {
    const stored =
      sessionStorage
        .getItem(
          "examBankSessionRole"
        );

    if (
      stored ===
        "teacher" ||
      stored ===
        "student"
    ) {
      return stored;
    }

    return getStoredToken()
      ? "teacher"
      : "";
  }
  catch {
    return "";
  }
}

export function getStoredDisplayName() {
  try {
    return sessionStorage
      .getItem(
        "examBankSessionDisplayName"
      ) || "";
  }
  catch {
    return "";
  }
}

export type DeckUsageEntry = {
  deckId: string;
  deckName: string;
  isDraft: boolean;
  section: "main" | "ride";
  amount: number;
  inventoryKey: string;
};

export type BrowseCardRow = {
  inventoryKey: string;
  amount: number;
  ownedAmount?: number;
  rentedAmount?: number;
  canonicalName?: string;
  deckUsageSummary?: DeckUsageEntry[];
  deckUsage?: DeckUsageEntry[];
  prints?: Array<{
    inventoryKey: string;
    amount: number;
    ownedAmount?: number;
    rentedAmount?: number;
    rarity?: string;
    syncStatus?: string;
    deckUsage?: DeckUsageEntry[];
  }>;
  card?: {
    name?: string;
    skillText?: string;
    cardType?: string;
    grade?: string;
    power?: string;
    shield?: string;
    nation?: string;
    race?: string;
    boosterName?: string;
    imageUrl?: string;
    syncStatus?: string;
    isTrigger?: boolean;
    triggerType?: "heal" | "critical" | "draw" | "front" | "none";
    isSentinel?: boolean;
  };
};

export type DeckEntry = {
  inventoryKey: string;
  canonicalName: string;
  amount: number;
};

export type DeckValidation = {
  isLegal: boolean;
  errors: string[];
  warnings: string[];
  mainCount: number;
  rideCount: number;
  nation?: string;
  canonicalCounts: Record<string, number>;
  triggerCounts: {
    total: number;
    heal: number;
    front: number;
    critical: number;
    draw: number;
  };
  sentinelCount: number;
  ownershipIssues: Array<{
    inventoryKey: string;
    owned: number;
    used: number;
  }>;
};

export type DeckRecord = {
  _id: string;
  name: string;
  isDraft: boolean;
  remark?: string;
  nation?: string;
  mainDeck: DeckEntry[];
  rideDeck: DeckEntry[];
  validationSnapshot?: DeckValidation;
};

export type RentalRecord = {
  _id: string;
  inventoryKey: string;
  canonicalName: string;
  amount: number;
  borrowerName: string;
  remark?: string;
  isReturned: boolean;
};

export type AuthUser = {
  id: string;
  username: string;
  isSuperadmin: boolean;
  mustResetPassword: boolean;
};

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

function normalizeInventoryKey(value: string): string {
  return value.trim().toUpperCase();
}

export function getStoredToken() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem("vg_auth_token") ?? "";
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;

  const raw = window.localStorage.getItem("vg_auth_user");

  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("vg_auth_token", token);
}

export function setStoredUser(user: AuthUser) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("vg_auth_user", JSON.stringify(user));
}

export function clearStoredToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("vg_auth_token");
  window.localStorage.removeItem("vg_auth_user");
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Request failed.");
  }

  return response.json() as Promise<T>;
}

export function signup(payload: { username: string; password: string; inviteCode: string }) {
  return apiFetch<{ token: string; user: AuthUser }>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function login(payload: { username: string; password: string }) {
  return apiFetch<{ token: string; user: AuthUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function changePassword(payload: { currentPassword: string; newPassword: string }) {
  return apiFetch<{ token: string; user: AuthUser }>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function superadminResetPassword(payload: {
  username: string;
  newPassword: string;
  mustResetPassword?: boolean;
}) {
  return apiFetch<{ ok: true }>("/api/auth/superadmin/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createInviteCode() {
  return apiFetch<{ code: string; createdAt: string }>("/api/auth/superadmin/invite-codes", {
    method: "POST",
  });
}

export function addInventory(inventoryKey: string, amount: number) {
  return apiFetch<{ ok: true }>("/api/inventory/add", {
    method: "POST",
    body: JSON.stringify({ inventoryKey: normalizeInventoryKey(inventoryKey), amount }),
  });
}

export function removeInventory(inventoryKey: string, amount: number) {
  return apiFetch<{ ok: true }>("/api/inventory/remove", {
    method: "POST",
    body: JSON.stringify({ inventoryKey: normalizeInventoryKey(inventoryKey), amount }),
  });
}

export function browseInventory(filters: {
  code?: string;
  name?: string;
  nation?: string;
  grade?: string;
  mode?: "prints" | "merged";
  page?: number;
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (filters.code) params.set("code", filters.code);
  if (filters.name) params.set("name", filters.name);
  if (filters.nation) params.set("nation", filters.nation);
  if (filters.grade) params.set("grade", filters.grade);
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  return apiFetch<{ items: BrowseCardRow[] }>(`/api/inventory/browse?${params.toString()}`);
}

export function syncCard(inventoryKey: string) {
  return apiFetch<{ ok: true; status: string }>(
    `/api/cards/${encodeURIComponent(normalizeInventoryKey(inventoryKey))}/sync?force=true`,
    { method: "POST" },
  );
}

export function listDecks() {
  return apiFetch<{ items: DeckRecord[] }>("/api/decks");
}

export function getDeck(id: string) {
  return apiFetch<DeckRecord>(`/api/decks/${id}`);
}

export function createDeck(payload: Omit<DeckRecord, "_id" | "validationSnapshot" | "nation">) {
  return apiFetch<DeckRecord>("/api/decks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateDeck(
  id: string,
  payload: Omit<DeckRecord, "_id" | "validationSnapshot" | "nation">,
) {
  return apiFetch<DeckRecord>(`/api/decks/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function listRentals() {
  return apiFetch<{ items: RentalRecord[] }>("/api/rentals");
}

export function createRental(payload: {
  inventoryKey: string;
  canonicalName: string;
  amount: number;
  borrowerName: string;
  remark?: string;
}) {
  return apiFetch<RentalRecord>("/api/rentals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function returnRental(id: string) {
  return apiFetch<RentalRecord>(`/api/rentals/${id}/return`, {
    method: "PUT",
  });
}

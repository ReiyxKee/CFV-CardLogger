"use client";

import { FormEvent, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addInventory,
  browseInventory,
  changePassword,
  clearStoredToken,
  createInviteCode,
  createDeck,
  createRental,
  getDeck,
  getStoredToken,
  getStoredUser,
  listDecks,
  listRentals,
  login,
  type AuthUser,
  type BrowseCardRow,
  type DeckEntry,
  type DeckRecord,
  type RentalRecord,
  removeInventory,
  returnRental,
  setStoredToken,
  setStoredUser,
  signup,
  superadminResetPassword,
  syncCard,
  updateDeck,
} from "../lib/api";

type Tab = "add" | "browse" | "decks" | "rentals";
type InventoryAction = "add" | "remove";
type DeckSection = "main" | "ride";

const tabs: { id: Tab; label: string }[] = [
  { id: "add", label: "Adjust Amount" },
  { id: "browse", label: "Browse" },
  { id: "decks", label: "Decks" },
  { id: "rentals", label: "Rentals" },
];

const nations = ["", "Dragon Empire", "Dark States", "Keter Sanctuary", "Stoicheia", "Brandt Gate", "Lyrical Monasterio"];
const grades = ["", "0", "1", "2", "3", "4"];
const BROWSE_PAGE_SIZE = 20;

const emptyDeck = {
  _id: "",
  name: "",
  isDraft: true,
  remark: "",
  nation: undefined,
  mainDeck: [] as DeckEntry[],
  rideDeck: [] as DeckEntry[],
};

function normalizeCanonicalName(value?: string) {
  return value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
}

function upsertDeckEntry(entries: DeckEntry[], nextEntry: DeckEntry) {
  const index = entries.findIndex((entry) => entry.inventoryKey === nextEntry.inventoryKey);
  if (index === -1) return [...entries, nextEntry];
  const updated = [...entries];
  updated[index] = { ...updated[index], amount: updated[index].amount + nextEntry.amount };
  return updated;
}

function decrementDeckEntry(entries: DeckEntry[], inventoryKey: string) {
  const index = entries.findIndex((entry) => entry.inventoryKey === inventoryKey);
  if (index === -1) return entries;
  const updated = [...entries];
  if (updated[index].amount <= 1) {
    updated.splice(index, 1);
  } else {
    updated[index] = { ...updated[index], amount: updated[index].amount - 1 };
  }
  return updated;
}

export function CardDirApp() {
  const [tab, setTab] = useState<Tab>("browse");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "changePassword">("login");
  const [authForm, setAuthForm] = useState({
    username: "",
    password: "",
    inviteCode: "",
    currentPassword: "",
    newPassword: "",
  });
  const [superadminReset, setSuperadminReset] = useState({ username: "", newPassword: "" });
  const [generatedInviteCode, setGeneratedInviteCode] = useState("");
  const [inventoryAction, setInventoryAction] = useState<InventoryAction>("add");
  const [inventoryKey, setInventoryKey] = useState("");
  const [amount, setAmount] = useState(1);
  const [deckAddInventoryKey, setDeckAddInventoryKey] = useState("");
  const [deckAddAmount, setDeckAddAmount] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [filters, setFilters] = useState({ code: "", name: "", nation: "", grade: "" });
  const [rows, setRows] = useState<BrowseCardRow[]>([]);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [browsePage, setBrowsePage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [decks, setDecks] = useState<DeckRecord[]>([]);
  const [activeDeck, setActiveDeck] = useState<Omit<DeckRecord, "validationSnapshot">>(emptyDeck);
  const [selectedDeckId, setSelectedDeckId] = useState("");
  const [rentals, setRentals] = useState<RentalRecord[]>([]);
  const [rentalForm, setRentalForm] = useState({
    inventoryKey: "",
    canonicalName: "",
    amount: 1,
    borrowerName: "",
    remark: "",
  });
  const [isPending, startTransition] = useTransition();
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const isSuperadmin = user?.isSuperadmin === true;

  useEffect(() => {
    const storedUser = getStoredUser();
    if (storedUser) {
      setUser(storedUser);
    }
  }, []);

  const browseRowsByKey = useMemo(
    () =>
      new Map(
        rows.flatMap((row) =>
          (row.prints ?? []).map((print) => [
            print.inventoryKey,
            {
              row,
              print,
            },
          ]),
        ),
      ),
    [rows],
  );

  async function hydrateApp() {
    if (!getStoredToken()) return;
    if (isSuperadmin) return;

    await Promise.all([loadBrowse(), refreshDecks(), refreshRentals()]);
  }

  useEffect(() => {
    startTransition(() => {
      hydrateApp().catch((error) => {
        clearStoredToken();
        setUser(null);
        setMessage(error instanceof Error ? error.message : "Failed to load app.");
      });
    });
  }, [user?.id]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore || tab !== "browse" || !user || isSuperadmin) return;

    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry?.isIntersecting || isLoadingMore || isPending) return;
      setIsLoadingMore(true);
      try {
        await loadBrowse(browsePage + 1, false);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Failed to load more cards.");
      } finally {
        setIsLoadingMore(false);
      }
    }, { rootMargin: "300px" });

    observer.observe(node);
    return () => observer.disconnect();
  }, [browsePage, hasMore, isLoadingMore, isPending, tab, user, isSuperadmin]);

  async function handleAuthSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    try {
      if (authMode === "login") {
        const result = await login({ username: authForm.username, password: authForm.password });
        setStoredToken(result.token);
        setStoredUser(result.user);
        setUser(result.user);
        if (result.user.mustResetPassword) {
          setAuthMode("changePassword");
        }
      } else if (authMode === "signup") {
        const result = await signup({
          username: authForm.username,
          password: authForm.password,
          inviteCode: authForm.inviteCode,
        });
        setStoredToken(result.token);
        setStoredUser(result.user);
        setUser(result.user);
      } else {
        const result = await changePassword({
          currentPassword: authForm.currentPassword,
          newPassword: authForm.newPassword,
        });
        setStoredToken(result.token);
        setStoredUser(result.user);
        setUser(result.user);
        setAuthMode("login");
        setMessage("Password updated.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication failed.");
    }
  }

  async function handleCreateInviteCode() {
    setMessage(null);

    try {
      const result = await createInviteCode();
      setGeneratedInviteCode(result.code);
      setMessage("Invite code created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to create invite code.");
    }
  }

  async function handleSuperadminReset(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    try {
      await superadminResetPassword({
        username: superadminReset.username,
        newPassword: superadminReset.newPassword,
        mustResetPassword: true,
      });
      setMessage(`Password reset for ${superadminReset.username}.`);
      setSuperadminReset({ username: "", newPassword: "" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Reset failed.");
    }
  }

  function logout() {
    clearStoredToken();
    setUser(null);
    setRows([]);
    setDecks([]);
    setRentals([]);
    setActiveDeck(emptyDeck);
    setSelectedDeckId("");
  }

  async function loadBrowse(page = 1, replace = true) {
    const payload = await browseInventory({ ...filters, mode: "merged", page, limit: BROWSE_PAGE_SIZE });
    setRows((current) => (replace ? payload.items : [...current, ...payload.items]));
    setBrowsePage(page);
    setHasMore(payload.items.length === BROWSE_PAGE_SIZE);
  }

  async function refreshDecks(selectedId?: string) {
    const payload = await listDecks();
    setDecks(payload.items);

    const preferred = selectedId ?? selectedDeckId;
    if (preferred) {
      const full = await getDeck(preferred);
      setActiveDeck({
        _id: full._id,
        name: full.name,
        isDraft: full.isDraft,
        remark: full.remark ?? "",
        nation: full.nation,
        mainDeck: full.mainDeck,
        rideDeck: full.rideDeck,
      });
      setSelectedDeckId(full._id);
    }
  }

  async function refreshRentals() {
    const payload = await listRentals();
    setRentals(payload.items);
  }

  function getDeckValidation() {
    const allEntries = [...activeDeck.mainDeck, ...activeDeck.rideDeck];
    const canonicalCounts: Record<string, number> = {};
    const ownershipIssues: Array<{ inventoryKey: string; owned: number; used: number }> = [];
    const nationsSeen = new Set<string>();
    const triggerCounts = { total: 0, heal: 0, front: 0, critical: 0, draw: 0 };
    let sentinelCount = 0;

    for (const entry of allEntries) {
      canonicalCounts[entry.canonicalName] = (canonicalCounts[entry.canonicalName] ?? 0) + entry.amount;
      const source = browseRowsByKey.get(entry.inventoryKey);
      const owned = source?.print.amount ?? 0;

      if (entry.amount > owned) ownershipIssues.push({ inventoryKey: entry.inventoryKey, owned, used: entry.amount });
      const nation = source?.row.card?.nation;
      if (nation && nation !== "none" && nation !== "Unknown Nation") nationsSeen.add(nation);
      if (source?.row.card?.isTrigger) {
        triggerCounts.total += entry.amount;
        const type = source.row.card.triggerType;
        if (type === "heal") triggerCounts.heal += entry.amount;
        if (type === "front") triggerCounts.front += entry.amount;
        if (type === "critical") triggerCounts.critical += entry.amount;
        if (type === "draw") triggerCounts.draw += entry.amount;
      }
      if (source?.row.card?.isSentinel) sentinelCount += entry.amount;
    }

    const errors: string[] = [];
    const mainCount = activeDeck.mainDeck.reduce((sum, entry) => sum + entry.amount, 0);
    const rideCount = activeDeck.rideDeck.reduce((sum, entry) => sum + entry.amount, 0);
    if (mainCount !== 50) errors.push(`Main deck: ${mainCount}/50`);
    if (rideCount !== 4) errors.push(`Ride deck: ${rideCount}/4`);
    if (nationsSeen.size > 1) errors.push("Multiple nations");
    if (triggerCounts.total > 16) errors.push(`Triggers: ${triggerCounts.total}/16`);
    if (triggerCounts.heal > 4) errors.push(`Heal: ${triggerCounts.heal}/4`);
    if (triggerCounts.front > 8) errors.push(`Front: ${triggerCounts.front}/8`);
    if (triggerCounts.critical > 8) errors.push(`Critical: ${triggerCounts.critical}/8`);
    if (triggerCounts.draw > 8) errors.push(`Draw: ${triggerCounts.draw}/8`);
    if (sentinelCount > 4) errors.push(`Sentinel: ${sentinelCount}/4`);
    if (ownershipIssues.length > 0) errors.push("Exceeds available copies");
    for (const [canonicalName, total] of Object.entries(canonicalCounts)) {
      if (total > 4) errors.push(`${canonicalName}: ${total}/4`);
    }

    return {
      mainCount,
      rideCount,
      nation: nationsSeen.size === 1 ? [...nationsSeen][0] : nationsSeen.size === 0 ? "none" : undefined,
      triggerCounts,
      sentinelCount,
      canonicalCounts,
      ownershipIssues,
      errors,
      isLegal: errors.length === 0,
    };
  }

  async function submitInventory(action: InventoryAction, event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      if (action === "add") await addInventory(inventoryKey, amount);
      else await removeInventory(inventoryKey, amount);
      setMessage(action === "add" ? "Inventory added." : "Inventory removed.");
      await loadBrowse(1, true);
      await refreshRentals();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed.");
    }
  }

  async function submitBrowse(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await loadBrowse(1, true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed.");
    }
  }

  async function handleSync(key: string) {
    setMessage(null);
    try {
      await syncCard(key);
      setMessage(`Sync finished for ${key}.`);
      await loadBrowse(1, true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sync failed.");
    }
  }

  async function adjustInventoryFromBrowse(action: InventoryAction, key: string) {
    setMessage(null);
    try {
      if (action === "add") await addInventory(key, 1);
      else await removeInventory(key, 1);
      setMessage(action === "add" ? `Added 1 to ${key}.` : `Removed 1 from ${key}.`);
      await loadBrowse(1, true);
      await refreshRentals();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update inventory.");
    }
  }

  function toggleGroup(key: string) {
    setExpandedGroups((current) => ({ ...current, [key]: !current[key] }));
  }

  function addCardToDeck(section: DeckSection, row: BrowseCardRow, inventoryKeyToAdd: string) {
    const nextEntry: DeckEntry = {
      inventoryKey: inventoryKeyToAdd,
      canonicalName: row.canonicalName ?? normalizeCanonicalName(row.card?.name),
      amount: 1,
    };

    setActiveDeck((current) => ({
      ...current,
      [section === "main" ? "mainDeck" : "rideDeck"]: upsertDeckEntry(
        section === "main" ? current.mainDeck : current.rideDeck,
        nextEntry,
      ),
    }));
  }

  function removeCardFromDeck(section: DeckSection, inventoryKeyToRemove: string) {
    setActiveDeck((current) => ({
      ...current,
      [section === "main" ? "mainDeck" : "rideDeck"]: decrementDeckEntry(
        section === "main" ? current.mainDeck : current.rideDeck,
        inventoryKeyToRemove,
      ),
    }));
  }

  function handleCreateDeck() {
    setActiveDeck(emptyDeck);
    setSelectedDeckId("");
    setMessage("New deck draft started.");
  }

  async function handleLoadDeck(id: string) {
    try {
      const deck = await getDeck(id);
      setSelectedDeckId(deck._id);
      setActiveDeck({
        _id: deck._id,
        name: deck.name,
        isDraft: deck.isDraft,
        remark: deck.remark ?? "",
        nation: deck.nation,
        mainDeck: deck.mainDeck,
        rideDeck: deck.rideDeck,
      });
      setMessage(`Loaded deck ${deck.name}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to load deck.");
    }
  }

  async function handleSaveDeck() {
    try {
      const payload = {
        name: activeDeck.name || "Untitled Deck",
        isDraft: activeDeck.isDraft,
        remark: activeDeck.remark ?? "",
        mainDeck: activeDeck.mainDeck,
        rideDeck: activeDeck.rideDeck,
      };
      const saved = activeDeck._id ? await updateDeck(activeDeck._id, payload) : await createDeck(payload);
      await refreshDecks(saved._id);
      setMessage(`Saved deck ${saved.name}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save deck.");
    }
  }

  async function handleDeckbuilderAddInventory(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await addInventory(deckAddInventoryKey, deckAddAmount);
      setMessage(`Added ${deckAddAmount} to ${deckAddInventoryKey}.`);
      setDeckAddInventoryKey("");
      setDeckAddAmount(1);
      await loadBrowse(1, true);
      await refreshRentals();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to add card.");
    }
  }

  async function handleCreateRental(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await createRental(rentalForm);
      setMessage(`Recorded rental for ${rentalForm.inventoryKey}.`);
      setRentalForm({ inventoryKey: "", canonicalName: "", amount: 1, borrowerName: "", remark: "" });
      await Promise.all([refreshRentals(), loadBrowse(1, true)]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to record rental.");
    }
  }

  async function handleReturnRental(id: string) {
    setMessage(null);
    try {
      await returnRental(id);
      setMessage("Rental returned.");
      await Promise.all([refreshRentals(), loadBrowse(1, true)]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to return rental.");
    }
  }

  const liveValidation = getDeckValidation();

  if (!user) {
    return (
      <main className="shell auth-shell">
        <section className="hero">
          <p className="eyebrow">VG Directory</p>
          <h1>VG-CardDir</h1>
          <p className="lede">Sign in with your account, or create one using an invite code.</p>
        </section>
        {message ? <p className="message">{message}</p> : null}
        <section className="panel auth-panel">
          <div className="tabs">
            <button className={authMode === "login" ? "tab active" : "tab"} onClick={() => setAuthMode("login")} type="button">Login</button>
            <button className={authMode === "signup" ? "tab active" : "tab"} onClick={() => setAuthMode("signup")} type="button">Signup</button>
          </div>
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            <label>
              Username
              <input value={authForm.username} onChange={(e) => setAuthForm((c) => ({ ...c, username: e.target.value }))} />
            </label>
            <label>
              Password
              <input type="password" value={authForm.password} onChange={(e) => setAuthForm((c) => ({ ...c, password: e.target.value }))} />
            </label>
            {authMode === "signup" ? (
              <label>
                Invite Code
                <input value={authForm.inviteCode} onChange={(e) => setAuthForm((c) => ({ ...c, inviteCode: e.target.value.toUpperCase() }))} />
              </label>
            ) : null}
            <button className="primary" type="submit">{authMode === "login" ? "Login" : "Create Account"}</button>
          </form>
        </section>
      </main>
    );
  }

  if (isSuperadmin) {
    return (
      <main className="shell auth-shell">
        <section className="hero">
          <p className="eyebrow">VG Directory</p>
          <h1>Superadmin</h1>
          <p className="lede">Use this panel to hard reset user passwords. Existing passwords are never recoverable.</p>
        </section>
        {message ? <p className="message">{message}</p> : null}
        <section className="panel auth-panel">
          <div className="deck-editor-head">
            <h2>Password Reset</h2>
            <button className="secondary" onClick={logout} type="button">Logout</button>
          </div>
          <div className="picker-actions">
            <button className="primary" onClick={handleCreateInviteCode} type="button">Create Invite Code</button>
            {generatedInviteCode ? <p className="message">Latest invite: {generatedInviteCode}</p> : null}
          </div>
          <form className="auth-form" onSubmit={handleSuperadminReset}>
            <label>
              Username
              <input value={superadminReset.username} onChange={(e) => setSuperadminReset((c) => ({ ...c, username: e.target.value }))} />
            </label>
            <label>
              New Temporary Password
              <input type="password" value={superadminReset.newPassword} onChange={(e) => setSuperadminReset((c) => ({ ...c, newPassword: e.target.value }))} />
            </label>
            <button className="primary" type="submit">Reset Password</button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">VG Directory</p>
        <h1>VG-CardDir</h1>
        <p className="lede">Track your own per-print Vanguard card inventory, browse canonical groupings, build decks, and record rentals.</p>
        <p className="meta">Signed in as {user.username}</p>
      </section>

      <nav className="tabs" aria-label="CardDir navigation">
        {tabs.map((item) => (
          <button key={item.id} className={tab === item.id ? "tab active" : "tab"} onClick={() => setTab(item.id)} type="button">
            {item.label}
          </button>
        ))}
        <button className="secondary" onClick={() => setAuthMode("changePassword")} type="button">Change Password</button>
        <button className="secondary" onClick={logout} type="button">Logout</button>
      </nav>

      {message ? <p className="message">{message}</p> : null}

      {authMode === "changePassword" ? (
        <section className="panel auth-panel">
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            <label>
              Current Password
              <input type="password" value={authForm.currentPassword} onChange={(e) => setAuthForm((c) => ({ ...c, currentPassword: e.target.value }))} />
            </label>
            <label>
              New Password
              <input type="password" value={authForm.newPassword} onChange={(e) => setAuthForm((c) => ({ ...c, newPassword: e.target.value }))} />
            </label>
            <div className="picker-actions">
              <button className="primary" type="submit">Update Password</button>
              <button className="secondary" onClick={() => setAuthMode("login")} type="button">Close</button>
            </div>
          </form>
        </section>
      ) : null}

      {tab === "add" ? (
        <section className="panel form-panel">
          <form onSubmit={(event) => submitInventory(inventoryAction, event)}>
            <div className="action-toggle" role="radiogroup" aria-label="Inventory action">
              <button className={inventoryAction === "add" ? "tab active" : "tab"} onClick={() => setInventoryAction("add")} type="button">Add by Amount</button>
              <button className={inventoryAction === "remove" ? "tab active" : "tab"} onClick={() => setInventoryAction("remove")} type="button">Remove by Amount</button>
            </div>
            <label>
              Card Code
              <input value={inventoryKey} onChange={(e) => setInventoryKey(e.target.value.toUpperCase())} placeholder="DZ-BT11/012-RRR or DZ-BT11/SEC04" />
            </label>
            <p className="field-help">Numeric card numbers need a rarity suffix. Print codes with built-in rarity can be entered directly.</p>
            <label>
              Amount
              <input min={1} type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
            </label>
            <button className="primary" type="submit">{inventoryAction === "add" ? "Add Inventory" : "Remove Inventory"}</button>
          </form>
        </section>
      ) : null}

      {tab === "browse" ? (
        <section className="panel">
          <form className="filters" onSubmit={submitBrowse}>
            <input value={filters.name} onChange={(e) => setFilters((c) => ({ ...c, name: e.target.value }))} placeholder="Search by name" />
            <input value={filters.code} onChange={(e) => setFilters((c) => ({ ...c, code: e.target.value.toUpperCase() }))} placeholder="Search by code" />
            <select value={filters.nation} onChange={(e) => setFilters((c) => ({ ...c, nation: e.target.value }))}>
              {nations.map((nation) => <option key={nation || "all"} value={nation}>{nation || "All Nations"}</option>)}
            </select>
            <select value={filters.grade} onChange={(e) => setFilters((c) => ({ ...c, grade: e.target.value }))}>
              {grades.map((grade) => <option key={grade || "all"} value={grade}>{grade || "All Grades"}</option>)}
            </select>
            <button className="primary" type="submit">{isPending ? "Loading..." : "Apply Filters"}</button>
          </form>

          <div className="card-grid">
            {rows.map((row) => (
              <article className="card-row grouped" key={row.canonicalName ?? row.inventoryKey}>
                <button className="group-summary" onClick={() => toggleGroup(row.canonicalName ?? row.inventoryKey)} type="button">
                  <div className="image-frame compact">
                    {row.card?.imageUrl ? <img alt={row.card.name ?? row.inventoryKey} src={row.card.imageUrl} className="card-image" /> : <div className="image-placeholder">No image</div>}
                  </div>
                  <div className="card-copy">
                    <div className="card-head">
                      <h2>{row.card?.name ?? row.inventoryKey}</h2>
                      <span className="pill">{row.card?.syncStatus ?? "unsynced"}</span>
                    </div>
                    <p className="owned">{row.prints?.map((print) => `${print.inventoryKey.split("/")[1] ?? print.inventoryKey}: ${print.amount}`).join(" | ")}</p>
                    <p className="meta">Available {row.amount} | Rented {row.rentedAmount ?? 0}</p>
                  </div>
                </button>

                {expandedGroups[row.canonicalName ?? row.inventoryKey] ? (
                  <div className="group-details">
                    {row.prints?.map((print) => (
                      <div className="print-row" key={print.inventoryKey}>
                        <div>
                          <p className="meta">{print.inventoryKey}</p>
                          <p className="owned">Available: {print.amount} | Owned: {print.ownedAmount ?? print.amount} | Rented: {print.rentedAmount ?? 0}</p>
                        </div>
                        <div className="print-actions">
                          <button className="secondary" onClick={() => adjustInventoryFromBrowse("remove", print.inventoryKey)} type="button">-1</button>
                          <button className="secondary" onClick={() => adjustInventoryFromBrowse("add", print.inventoryKey)} type="button">+1</button>
                          <button className="secondary" onClick={() => handleSync(print.inventoryKey)} type="button">{print.syncStatus === "synced" ? "Resync Card" : "Sync Card"}</button>
                          <button
                            className="secondary"
                            onClick={() => setRentalForm((c) => ({ ...c, inventoryKey: print.inventoryKey, canonicalName: row.canonicalName ?? normalizeCanonicalName(row.card?.name) }))}
                            type="button"
                          >
                            Rent Out
                          </button>
                        </div>
                      </div>
                    ))}
                    <p className="meta">{row.card?.nation ?? "Unknown Nation"} | {row.card?.grade ?? "Unknown Grade"}</p>
                    <p className="booster">{row.card?.boosterName ?? "Booster unknown"}</p>
                    <p className="skill">{row.card?.skillText ?? "No synced card text yet."}</p>
                  </div>
                ) : null}
              </article>
            ))}
            {rows.length === 0 ? <p className="empty">No cards matched the current filters.</p> : null}
            {rows.length > 0 ? <div className="load-more-sentinel" ref={loadMoreRef} /> : null}
            {isLoadingMore ? <p className="empty">Loading more cards...</p> : null}
            {!hasMore && rows.length > 0 ? <p className="empty">End of directory.</p> : null}
          </div>
        </section>
      ) : null}

      {tab === "decks" ? (
        <section className="panel deck-layout">
          <aside className="deck-sidebar">
            <div className="deck-sidebar-head">
              <h2>Decks</h2>
              <button className="secondary" onClick={handleCreateDeck} type="button">New Deck</button>
            </div>
            <div className="deck-list">
              {decks.map((deck) => (
                <button key={deck._id} className={selectedDeckId === deck._id ? "deck-list-item active-list-item" : "deck-list-item"} onClick={() => handleLoadDeck(deck._id)} type="button">
                  <span className="deck-list-name">{deck.name}</span>
                  {!deck.validationSnapshot?.isLegal && !deck.isDraft ? <span className="deck-list-alert">!</span> : null}
                </button>
              ))}
            </div>
          </aside>

          <div className="deck-main">
            <div className="deck-editor">
              <div className="deck-editor-head">
                <h2>{activeDeck._id ? "Edit Deck" : "New Deck"}</h2>
                <button className="primary" onClick={handleSaveDeck} type="button">Save Deck</button>
              </div>
              <label>
                Deck Name
                <input value={activeDeck.name} onChange={(e) => setActiveDeck((c) => ({ ...c, name: e.target.value }))} placeholder="My Deck" />
              </label>
              <label>
                Remarks
                <textarea className="deck-remark" value={activeDeck.remark ?? ""} onChange={(e) => setActiveDeck((c) => ({ ...c, remark: e.target.value }))} placeholder="Optional deck remarks" />
              </label>
              <label className="checkbox-row">
                <input checked={activeDeck.isDraft} onChange={(e) => setActiveDeck((c) => ({ ...c, isDraft: e.target.checked }))} type="checkbox" />
                Save as draft
              </label>

              <div className="deck-validation">
                <p>Main: {liveValidation.mainCount}/50</p>
                <p>Ride: {liveValidation.rideCount}/4</p>
                <p>Nation: {liveValidation.nation ?? "Mixed"}</p>
                <p>Triggers: {liveValidation.triggerCounts.total}/16</p>
                <p>Heal: {liveValidation.triggerCounts.heal}/4</p>
                <p>Front: {liveValidation.triggerCounts.front}/8</p>
                <p>Critical: {liveValidation.triggerCounts.critical}/8</p>
                <p>Draw: {liveValidation.triggerCounts.draw}/8</p>
                <p>Sentinel: {liveValidation.sentinelCount}/4</p>
              </div>
              {liveValidation.errors.length > 0 ? <div className="deck-errors">{liveValidation.errors.map((error) => <p key={error}>{error}</p>)}</div> : null}

              <div className="deck-sections">
                <div className="deck-section">
                  <h3>Main Deck</h3>
                  {activeDeck.mainDeck.map((entry) => (
                    <div className="deck-entry-row" key={`main-${entry.inventoryKey}`}>
                      <span>{entry.inventoryKey}</span>
                      <span>x{entry.amount}</span>
                      <button className="secondary" onClick={() => removeCardFromDeck("main", entry.inventoryKey)} type="button">Remove</button>
                    </div>
                  ))}
                </div>
                <div className="deck-section">
                  <h3>Ride Deck</h3>
                  {activeDeck.rideDeck.map((entry) => (
                    <div className="deck-entry-row" key={`ride-${entry.inventoryKey}`}>
                      <span>{entry.inventoryKey}</span>
                      <span>x{entry.amount}</span>
                      <button className="secondary" onClick={() => removeCardFromDeck("ride", entry.inventoryKey)} type="button">Remove</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="deck-picker">
              <h2>Owned Cards</h2>
              <form className="deck-quick-add" onSubmit={handleDeckbuilderAddInventory}>
                <label>
                  Add Card To Directory
                  <input value={deckAddInventoryKey} onChange={(e) => setDeckAddInventoryKey(e.target.value.toUpperCase())} placeholder="DZ-BT11/012-RRR or DZ-BT11/SEC04" />
                </label>
                <label>
                  Amount
                  <input min={1} type="number" value={deckAddAmount} onChange={(e) => setDeckAddAmount(Number(e.target.value))} />
                </label>
                <button className="primary" type="submit">Add To Directory</button>
              </form>
              <div className="card-grid">
                {rows.map((row) => (
                  <article className="card-row grouped" key={`deck-${row.canonicalName ?? row.inventoryKey}`}>
                    <button className="group-summary" onClick={() => toggleGroup(`deck-${row.canonicalName ?? row.inventoryKey}`)} type="button">
                      <div className="image-frame compact">
                        {row.card?.imageUrl ? <img alt={row.card.name ?? row.inventoryKey} src={row.card.imageUrl} className="card-image" /> : <div className="image-placeholder">No image</div>}
                      </div>
                      <div className="card-copy">
                        <div className="card-head">
                          <h2>{row.card?.name ?? row.inventoryKey}</h2>
                          <span className="pill">{row.card?.nation ?? "none"}</span>
                        </div>
                        <p className="owned">{row.prints?.map((print) => `${print.inventoryKey.split("/")[1] ?? print.inventoryKey}: ${print.amount}`).join(" | ")}</p>
                      </div>
                    </button>
                    {expandedGroups[`deck-${row.canonicalName ?? row.inventoryKey}`] ? (
                      <div className="group-details">
                        {row.prints?.map((print) => (
                          <div className="print-row" key={`pick-${print.inventoryKey}`}>
                            <div>
                              <p className="meta">{print.inventoryKey}</p>
                              <p className="owned">Available: {print.amount}</p>
                            </div>
                            <div className="picker-actions">
                              <button className="secondary" onClick={() => addCardToDeck("main", row, print.inventoryKey)} type="button">Add Main</button>
                              <button className="secondary" onClick={() => addCardToDeck("ride", row, print.inventoryKey)} type="button">Add Ride</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {tab === "rentals" ? (
        <section className="panel deck-layout">
          <div className="deck-editor">
            <h2>Rent Out Card</h2>
            <form className="auth-form" onSubmit={handleCreateRental}>
              <label>
                Inventory Key
                <input value={rentalForm.inventoryKey} onChange={(e) => setRentalForm((c) => ({ ...c, inventoryKey: e.target.value.toUpperCase() }))} />
              </label>
              <label>
                Canonical Name
                <input value={rentalForm.canonicalName} onChange={(e) => setRentalForm((c) => ({ ...c, canonicalName: e.target.value.toLowerCase() }))} />
              </label>
              <label>
                Amount
                <input min={1} type="number" value={rentalForm.amount} onChange={(e) => setRentalForm((c) => ({ ...c, amount: Number(e.target.value) }))} />
              </label>
              <label>
                Borrower
                <input value={rentalForm.borrowerName} onChange={(e) => setRentalForm((c) => ({ ...c, borrowerName: e.target.value }))} />
              </label>
              <label>
                Remark
                <textarea value={rentalForm.remark} onChange={(e) => setRentalForm((c) => ({ ...c, remark: e.target.value }))} />
              </label>
              <button className="primary" type="submit">Record Rental</button>
            </form>
          </div>
          <div className="deck-picker">
            <h2>Rental History</h2>
            <div className="deck-list">
              {rentals.map((rental) => (
                <div className="deck-list-item" key={rental._id}>
                  <div>
                    <strong>{rental.inventoryKey}</strong>
                    <div className="meta">{rental.borrowerName} | x{rental.amount}</div>
                    {rental.remark ? <div className="meta">{rental.remark}</div> : null}
                  </div>
                  {!rental.isReturned ? (
                    <button className="secondary" onClick={() => handleReturnRental(rental._id)} type="button">Return</button>
                  ) : (
                    <span className="pill">Returned</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}

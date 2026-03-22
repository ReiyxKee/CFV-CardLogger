const INVENTORY_KEY_PATTERN =
  /^(?<setCode>[A-Z0-9-]+)\/(?<printCode>[A-Z0-9]+)(?:-(?<rarity>[A-Z0-9]+))?$/;

export type ParsedInventoryKey = {
  inventoryKey: string;
  setCode: string;
  cardNo: string;
  rarity: string;
  cardQueryCodeEn: string;
  cardQueryCodeJp: string;
};

export function parseInventoryKey(raw: string): ParsedInventoryKey {
  const normalized = normalizeInventoryKey(raw);
  const match = INVENTORY_KEY_PATTERN.exec(normalized);

  if (!match?.groups) {
    throw new Error(
      "Invalid inventory key. Use {BoosterSet}/{CardId}-{Rarity} like DZ-BT11/012-RRR, or embedded-rarity print codes like DZ-BT11/SR15, DZ-BT11/SEC04, or DZ-BT11/FFR07.",
    );
  }

  const { setCode, printCode } = match.groups;
  const rarity = match.groups.rarity ?? inferRarityFromPrintCode(printCode);

  return {
    inventoryKey: normalized,
    setCode,
    cardNo: printCode,
    rarity,
    cardQueryCodeEn: `${setCode}/${printCode}EN`,
    cardQueryCodeJp: `${setCode}/${printCode}`,
  };
}

function normalizeInventoryKey(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, " ");
  const withHyphenRarity = compact.replace(
    /^(?<setCode>[A-Z0-9-]+)\/(?<printCode>[A-Z0-9]+)\s+(?<rarity>[A-Z0-9]+)$/i,
    "$<setCode>/$<printCode>-$<rarity>",
  );

  const withoutSpaces = withHyphenRarity.replace(/\s+/g, "");
  const setCodeMatch = /^(DZBT\d{2})(\/.*)$/i.exec(withoutSpaces);

  if (setCodeMatch) {
    return `DZ-BT${setCodeMatch[1].slice(-2)}${setCodeMatch[2]}`;
  }

  return withoutSpaces;
}

function inferRarityFromPrintCode(printCode: string): string {
  const match = /^(?<rarity>[A-Z]+)\d+$/i.exec(printCode);

  if (!match?.groups?.rarity) {
    throw new Error(
      "Numeric card IDs need an explicit rarity, for example DZ-BT11/012-RRR. Embedded-rarity print codes like SR15, SEC04, and FFR07 can be entered directly.",
    );
  }

  return match.groups.rarity.toUpperCase();
}

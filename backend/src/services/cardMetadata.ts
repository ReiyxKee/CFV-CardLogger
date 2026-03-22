export type TriggerType = "heal" | "critical" | "draw" | "front" | "none";

export function normalizeNation(raw?: string): string | undefined {
  const value = raw?.trim();

  if (!value || value === "-" || value.toLowerCase() === "none") {
    return "none";
  }

  return value;
}

export function deriveTriggerType(cardType?: string, skillText?: string): TriggerType {
  const type = `${cardType ?? ""} ${skillText ?? ""}`.toLowerCase();

  if (!type.includes("trigger")) {
    return "none";
  }

  if (type.includes("heal")) return "heal";
  if (type.includes("critical")) return "critical";
  if (type.includes("draw")) return "draw";
  if (type.includes("front")) return "front";
  return "none";
}

export function deriveIsSentinel(skillText?: string): boolean {
  return /sentinel/i.test(skillText ?? "");
}

export function deriveUnitClass(cardType?: string): string {
  const type = (cardType ?? "").trim().toLowerCase();

  if (type.includes("trigger")) return "trigger_unit";
  if (type.includes("normal unit")) return "normal_unit";
  if (type.includes("blitz order")) return "blitz_order";
  if (type.includes("set order")) return "set_order";
  if (type.includes("normal order")) return "normal_order";
  if (type.includes("order")) return "order";
  return "other";
}

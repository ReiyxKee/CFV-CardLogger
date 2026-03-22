import * as cheerio from "cheerio";

export interface ScrapedCardData {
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
  sourceImageUrl?: string;
  sourceLocale: "en" | "jp";
}

const USER_AGENT = "VG-CardDir/1.0";

async function fetchHtml(url: string): Promise<string | null> {
  const response = await fetch(url, {
    headers: {
      "user-agent": USER_AGENT,
    },
  });

  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }

    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }

  return response.text();
}

function cleanText(value?: string | null): string | undefined {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized || undefined;
}

function absoluteUrl(baseUrl: string, path?: string): string | undefined {
  if (!path) {
    return undefined;
  }

  try {
    return new URL(path, baseUrl).toString();
  } catch {
    return undefined;
  }
}

function detailText($: cheerio.CheerioAPI, selector: string): string | undefined {
  return cleanText($(selector).first().text());
}

function detailHtmlAsText(
  $: cheerio.CheerioAPI,
  selector: string,
): string | undefined {
  const container = $(selector).first().clone();

  if (container.length === 0) {
    return undefined;
  }

  container.find("br").replaceWith("\n");
  return cleanText(container.text().replace(/\n\s+/g, "\n"));
}

export function parseCardPage(
  html: string,
  sourceLocale: "en" | "jp",
  pageUrl: string,
): ScrapedCardData | null {
  const $ = cheerio.load(html);
  const detail = $(".cardlist_detail").first();

  if (detail.length === 0) {
    return null;
  }

  const name = detailText($, ".cardlist_detail .data .name .face");

  if (!name) {
    return null;
  }

  return {
    name,
    skillText: detailHtmlAsText($, ".cardlist_detail .data .effect"),
    cardType: detailText($, ".cardlist_detail .data .text-list .type"),
    grade: detailText($, ".cardlist_detail .data .text-list .grade"),
    power: detailText($, ".cardlist_detail .data .text-list .power"),
    shield: detailText($, ".cardlist_detail .data .text-list .shield"),
    nation: detailText($, ".cardlist_detail .data .text-list .nation"),
    race: detailText($, ".cardlist_detail .data .text-list .race"),
    boosterName:
      detailText($, ".system-box > h3.style-h3") ??
      detailText($, ".cardlist_contain table tr td:nth-child(2)"),
    imageUrl: absoluteUrl(pageUrl, $(".cardlist_detail .image .main img").first().attr("src")),
    sourceImageUrl: absoluteUrl(
      pageUrl,
      $(".cardlist_detail .image .main img").first().attr("src"),
    ),
    sourceLocale,
  };
}

export async function scrapeCard(
  cardQueryCodeEn: string,
  cardQueryCodeJp: string,
): Promise<ScrapedCardData | null> {
  const enUrl = `https://en.cf-vanguard.com/cardlist/?cardno=${encodeURIComponent(cardQueryCodeEn)}`;
  const jpUrl = `https://cf-vanguard.com/cardlist/?cardno=${encodeURIComponent(cardQueryCodeJp)}`;

  const enHtml = await fetchHtml(enUrl);
  const enData = enHtml ? parseCardPage(enHtml, "en", enUrl) : null;

  const jpHtml = await fetchHtml(jpUrl);
  const jpData = jpHtml ? parseCardPage(jpHtml, "jp", jpUrl) : null;

  if (!enData && !jpData) {
    return null;
  }

  return {
    name: enData?.name ?? jpData?.name,
    skillText: enData?.skillText ?? jpData?.skillText,
    cardType: enData?.cardType ?? jpData?.cardType,
    grade: enData?.grade ?? jpData?.grade,
    power: enData?.power ?? jpData?.power,
    shield: enData?.shield ?? jpData?.shield,
    nation: enData?.nation ?? jpData?.nation,
    race: enData?.race ?? jpData?.race,
    boosterName: enData?.boosterName ?? jpData?.boosterName,
    imageUrl: jpData?.imageUrl ?? enData?.imageUrl,
    sourceImageUrl: jpData?.sourceImageUrl ?? enData?.sourceImageUrl,
    sourceLocale: enData ? "en" : "jp",
  };
}

import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { prospectScans } from "@/lib/db/schema";
import { requireContext } from "@/lib/auth/context";
import { buildSireneQuery, formatEstablishmentAddress, scoreProspect, type ProspectCandidate, type WebsiteStatus } from "@/lib/prospect-ai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const inputSchema = z.object({
  location: z.string().trim().max(60).optional().default(""),
  activityCode: z.string().trim().max(6).optional().default(""),
  limit: z.number().int().min(5).max(25).default(15),
});

type SireneEstablishment = {
  siret: string;
  siren: string;
  etatAdministratifEtablissement?: string;
  statutDiffusionEtablissement?: string;
  activitePrincipaleEtablissement?: string;
  libelleVoieEtablissement?: string;
  numeroVoieEtablissement?: string;
  indiceRepetitionEtablissement?: string;
  typeVoieEtablissement?: string;
  codePostalEtablissement?: string;
  libelleCommuneEtablissement?: string;
  trancheEffectifsEtablissement?: string;
  denominationUsuelleEtablissement?: string[];
  uniteLegale?: {
    denominationUniteLegale?: string;
    nomUniteLegale?: string;
    prenom1UniteLegale?: string;
    denominationUsuelle1UniteLegale?: string;
  };
};

type SireneResponse = { etablissements?: SireneEstablishment[]; header?: { total?: number } };

const excludedHosts = [
  "facebook.com", "instagram.com", "linkedin.com", "pagesjaunes.fr",
  "societe.com", "pappers.fr", "tripadvisor.", "ubereats.com",
  "deliveroo.fr", "yelp.", "annuaire-entreprises.data.gouv.fr",
];

async function findOfficialWebsite(name: string, city: string): Promise<{ status: WebsiteStatus; url: string | null }> {
  const key = process.env.BING_SEARCH_API_KEY;
  if (!key) return { status: "not_checked", url: null };
  try {
    const endpoint = new URL("https://api.bing.microsoft.com/v7.0/search");
    endpoint.searchParams.set("q", `"${name}" ${city} site officiel`);
    endpoint.searchParams.set("count", "6");
    endpoint.searchParams.set("responseFilter", "Webpages");
    const response = await fetch(endpoint, {
      headers: { "Ocp-Apim-Subscription-Key": key },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return { status: "not_checked", url: null };
    const data = await response.json() as { webPages?: { value?: Array<{ url?: string; name?: string; snippet?: string }> } };
    const results = data.webPages?.value ?? [];
    const nameTokens = name.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").split(/[^a-z0-9]+/).filter((token) => token.length > 2);
    const official = results.find((result) => {
      if (!result.url) return false;
      try {
        const host = new URL(result.url).hostname.toLowerCase().replace(/^www\./, "");
        const title = (result.name ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
        const matchedName = nameTokens.length <= 1
          ? nameTokens.some((token) => title.includes(token) || host.includes(token))
          : nameTokens.filter((token) => title.includes(token) || host.includes(token)).length >= 2;
        return matchedName && !excludedHosts.some((excluded) => host.includes(excluded));
      } catch {
        return false;
      }
    });
    return official?.url
      ? { status: "found", url: official.url }
      : { status: "not_found", url: null };
  } catch {
    return { status: "not_checked", url: null };
  }
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const output = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      output[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return output;
}


export async function GET(request: Request) {
  if (!isDatabaseConfigured()) return Response.json({ error: "DATABASE_NOT_CONFIGURED", message: "La base NOVA doit être configurée pour consulter l’historique." }, { status: 503 });
  const auth = await requireContext(request);
  if (auth.response) return auth.response;
  const context = auth.context!;
  if (!["OWNER", "ADMIN", "MANAGER"].includes(context.membership.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const data = await getDb().select({
    id: prospectScans.id,
    location: prospectScans.location,
    activityCode: prospectScans.activityCode,
    requestedLimit: prospectScans.requestedLimit,
    totalAvailable: prospectScans.totalAvailable,
    resultCount: prospectScans.resultCount,
    websiteChecks: prospectScans.websiteChecks,
    results: prospectScans.results,
    createdAt: prospectScans.createdAt,
  }).from(prospectScans)
    .where(eq(prospectScans.organizationId, context.organization.id))
    .orderBy(desc(prospectScans.createdAt))
    .limit(20);
  return Response.json({ data });
}

export async function POST(request: Request) {
  const auth = await requireContext(request);
  if (auth.response) return auth.response;
  if (!["OWNER", "ADMIN", "MANAGER"].includes(auth.context!.membership.role)) {
    return Response.json({ error: "FORBIDDEN", message: "Le rôle Manager ou supérieur est requis pour lancer un scan." }, { status: 403 });
  }

  if (!isDatabaseConfigured()) return Response.json({ error: "DATABASE_NOT_CONFIGURED", message: "Connectez la base PostgreSQL NOVA pour enregistrer les scans." }, { status: 503 });

  const token = process.env.INSEE_API_TOKEN;
  if (!token) {
    return Response.json({
      error: "INSEE_API_NOT_CONFIGURED",
      message: "Ajoutez INSEE_API_TOKEN dans les variables d’environnement pour activer la recherche Sirene.",
    }, { status: 503 });
  }

  try {
    const input = inputSchema.parse(await request.json());
    const endpoint = new URL("https://api.insee.fr/api-sirene/3.11/siret");
    endpoint.searchParams.set("q", buildSireneQuery(input));
    endpoint.searchParams.set("nombre", String(input.limit));
    endpoint.searchParams.set("debut", "0");
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) {
      return Response.json({ error: "INSEE_AUTH_FAILED", message: "Le jeton Sirene est invalide ou n’a pas accès à l’API ouverte." }, { status: 502 });
    }
    if (!response.ok) {
      return Response.json({ error: "INSEE_UPSTREAM_ERROR", message: `L’API Sirene a répondu avec le statut ${response.status}.` }, { status: 502 });
    }
    const payload = await response.json() as SireneResponse;
    const establishments = (payload.etablissements ?? []).filter((item) =>
      item.etatAdministratifEtablissement === "A" && item.statutDiffusionEtablissement === "O",
    );

    const base = establishments.map((item) => {
      const name = item.denominationUsuelleEtablissement?.find(Boolean)
        || item.uniteLegale?.denominationUsuelle1UniteLegale
        || item.uniteLegale?.denominationUniteLegale
        || [item.uniteLegale?.prenom1UniteLegale, item.uniteLegale?.nomUniteLegale].filter(Boolean).join(" ")
        || "Établissement sans dénomination";
      return {
        siret: item.siret,
        siren: item.siren,
        name,
        activityCode: item.activitePrincipaleEtablissement ?? null,
        activityLabel: item.activitePrincipaleEtablissement ?? null,
        address: formatEstablishmentAddress(item),
        postalCode: item.codePostalEtablissement ?? "",
        city: item.libelleCommuneEtablissement ?? "",
        employeeBand: item.trancheEffectifsEtablissement ?? null,
      };
    });

    const results = await mapWithConcurrency(base, 4, async (item): Promise<ProspectCandidate> => {
      const website = await findOfficialWebsite(item.name, item.city);
      const rating = scoreProspect({ ...item, websiteStatus: website.status });
      return { ...item, websiteStatus: website.status, websiteUrl: website.url, ...rating };
    });

    const totalAvailable = payload.header?.total ?? results.length;
    const websiteChecks = process.env.BING_SEARCH_API_KEY ? "enabled" : "not_configured";
    const [savedScan] = await getDb().insert(prospectScans).values({
      organizationId: auth.context!.organization.id,
      userId: auth.context!.user.id,
      location: input.location,
      activityCode: input.activityCode,
      requestedLimit: input.limit,
      totalAvailable,
      resultCount: results.length,
      websiteChecks,
      results,
    }).returning({ id: prospectScans.id });

    return Response.json({
      scanId: savedScan.id,
      data: results,
      meta: {
        returned: results.length,
        totalAvailable,
        websiteChecks,
        source: "INSEE Sirene 3.11",
        scannedAt: new Date().toISOString(),
        excludedPartialDiffusion: true,
        persisted: true,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: "INVALID_INPUT", issues: error.issues }, { status: 422 });
    if (error instanceof SyntaxError) return Response.json({ error: "INVALID_JSON" }, { status: 400 });
    console.error("NOVA Prospect AI scan failed", error);
    return Response.json({ error: "SCAN_FAILED", message: "Le scan n’a pas pu aboutir. Réessayez dans quelques instants." }, { status: 500 });
  }
}

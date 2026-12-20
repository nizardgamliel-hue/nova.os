export type WebsiteStatus = "found" | "not_found" | "not_checked";

export type ProspectCandidate = {
  siret: string;
  siren: string;
  name: string;
  activityCode: string | null;
  activityLabel: string | null;
  address: string;
  postalCode: string;
  city: string;
  employeeBand: string | null;
  websiteStatus: WebsiteStatus;
  websiteUrl: string | null;
  score: number;
  scoreLabel: string;
};

export function buildSireneQuery(input: { location?: string; activityCode?: string }) {
  const clauses = [
    "etatAdministratifEtablissement:A",
    "statutDiffusionEtablissement:O",
  ];
  const location = input.location?.trim();
  if (location) {
    if (/^\d{2,5}$/.test(location)) {
      clauses.push(`codePostalEtablissement:${location}*`);
    } else {
      const safe = location.replace(/["\\\\]/g, " ").replace(/[^\p{L}\p{N} '-]/gu, " ").trim().slice(0, 60);
      if (safe) clauses.push(`libelleCommuneEtablissement:"${safe.toUpperCase()}"`);
    }
  }
  const activityCode = input.activityCode?.trim().toUpperCase();
  if (activityCode && /^[0-9A-Z.]{2,6}$/.test(activityCode)) {
    clauses.push(`activitePrincipaleEtablissement:${activityCode}`);
  }
  return clauses.join(" AND ");
}

export function scoreProspect(candidate: Pick<ProspectCandidate, "websiteStatus" | "activityCode" | "postalCode" | "name">) {
  let score = 35;
  if (candidate.websiteStatus === "not_found") score += 35;
  if (candidate.websiteStatus === "not_checked") score += 8;
  if (candidate.activityCode) score += 10;
  if (candidate.postalCode) score += 5;
  if (candidate.name.trim().length > 2) score += 7;
  const value = Math.min(92, score);
  return {
    score: value,
    scoreLabel: value >= 75 ? "Prioritaire" : value >= 55 ? "À étudier" : "À vérifier",
  };
}

export function formatEstablishmentAddress(value: {
  numeroVoieEtablissement?: string;
  indiceRepetitionEtablissement?: string;
  typeVoieEtablissement?: string;
  libelleVoieEtablissement?: string;
}) {
  return [
    value.numeroVoieEtablissement,
    value.indiceRepetitionEtablissement,
    value.typeVoieEtablissement,
    value.libelleVoieEtablissement,
  ].filter(Boolean).join(" ") || "Adresse non renseignée";
}

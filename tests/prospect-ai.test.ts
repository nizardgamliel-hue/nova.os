import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSireneQuery, formatEstablishmentAddress, scoreProspect } from "../lib/prospect-ai";

test("Sirene query filters active, fully diffusible establishments", () => {
  const query = buildSireneQuery({});
  assert.match(query, /etatAdministratifEtablissement:A/);
  assert.match(query, /statutDiffusionEtablissement:O/);
});

test("Sirene query supports postal codes and valid NAF codes", () => {
  const query = buildSireneQuery({ location: "75015", activityCode: "56.10A" });
  assert.match(query, /codePostalEtablissement:75015\*/);
  assert.match(query, /activitePrincipaleEtablissement:56\.10A/);
});

test("invalid NAF values are ignored", () => {
  assert.doesNotMatch(buildSireneQuery({ activityCode: "x OR *" }), /activitePrincipale/);
});

test("address formatting avoids empty fragments", () => {
  assert.equal(formatEstablishmentAddress({ numeroVoieEtablissement: "12", typeVoieEtablissement: "RUE", libelleVoieEtablissement: "DE LA PAIX" }), "12 RUE DE LA PAIX");
  assert.equal(formatEstablishmentAddress({}), "Adresse non renseignée");
});

test("website evidence affects the prospect score", () => {
  const noSite = scoreProspect({ websiteStatus: "not_found", activityCode: "56.10A", postalCode: "75015", name: "Restaurant Exemple" });
  const unknown = scoreProspect({ websiteStatus: "not_checked", activityCode: "56.10A", postalCode: "75015", name: "Restaurant Exemple" });
  assert.ok(noSite.score > unknown.score);
});

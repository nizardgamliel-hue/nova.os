"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownToLine, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, Globe2, LoaderCircle, MapPin, Search, ShieldCheck, Sparkles, Target, XCircle } from "lucide-react";
import type { ProspectCandidate } from "@/lib/prospect-ai";

type ScanMeta = { returned: number; totalAvailable: number; websiteChecks: "enabled" | "not_configured"; source: string; scannedAt: string };
type ScanHistory = { id: string; location: string; activityCode: string; requestedLimit: number; totalAvailable: number; resultCount: number; websiteChecks: "enabled" | "not_configured"; results: ProspectCandidate[]; createdAt: string };
const number = new Intl.NumberFormat("fr-FR");
const statusLabel = (status: ProspectCandidate["websiteStatus"]) => status === "found" ? "Site détecté" : status === "not_found" ? "Aucun site repéré" : "Non vérifié";

export function ProspectAiDashboard() {
  const [location, setLocation] = useState("");
  const [activityCode, setActivityCode] = useState("");
  const [limit, setLimit] = useState("15");
  const [results, setResults] = useState<ProspectCandidate[]>([]);
  const [meta, setMeta] = useState<ScanMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [history, setHistory] = useState<ScanHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);


  useEffect(() => {
    let active = true;
    fetch("/api/prospect-ai/scan", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Historique indisponible");
        return response.json();
      })
      .then((payload) => {
        if (!active) return;
        const items = (payload.data ?? []) as ScanHistory[];
        setHistory(items);
        if (items[0]) {
          setResults(items[0].results ?? []);
          setMeta({
            returned: items[0].resultCount,
            totalAvailable: items[0].totalAvailable,
            websiteChecks: items[0].websiteChecks,
            source: "INSEE Sirene 3.11",
            scannedAt: new Date(items[0].createdAt).toISOString(),
          });
        }
      })
      .catch(() => undefined)
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, []);

  function restoreScan(scan: ScanHistory) {
    setResults(scan.results ?? []);
    setMeta({
      returned: scan.resultCount,
      totalAvailable: scan.totalAvailable,
      websiteChecks: scan.websiteChecks,
      source: "INSEE Sirene 3.11",
      scannedAt: new Date(scan.createdAt).toISOString(),
    });
    setLocation(scan.location);
    setActivityCode(scan.activityCode);
    setLimit(String(scan.requestedLimit));
    setFilter("all");
  }

  const visible = useMemo(() => results.filter((item) => filter === "all" || item.websiteStatus === filter), [results, filter]);
  const noWebsite = results.filter((item) => item.websiteStatus === "not_found").length;
  const websitesFound = results.filter((item) => item.websiteStatus === "found").length;
  const notChecked = results.filter((item) => item.websiteStatus === "not_checked").length;

  async function runScan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResults([]);
    setMeta(null);
    try {
      const response = await fetch("/api/prospect-ai/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location, activityCode, limit: Number(limit) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Impossible de lancer le scan.");
      setResults(payload.data ?? []);
      setMeta(payload.meta ?? null);
      const refreshed = await fetch("/api/prospect-ai/scan", { cache: "no-store" });
      if (refreshed.ok) {
        const saved = await refreshed.json();
        setHistory(saved.data ?? []);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  function exportCsv() {
    const rows = [
      ["Établissement", "SIRET", "Activité NAF", "Adresse", "Code postal", "Ville", "Site", "URL", "Score"],
      ...visible.map((item) => [item.name, item.siret, item.activityCode ?? "", item.address, item.postalCode, item.city, statusLabel(item.websiteStatus), item.websiteUrl ?? "", String(item.score)]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nova-prospect-ai-scan.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="prospect-ai-page">
      <header className="prospect-ai-heading">
        <div>
          <div className="prospect-ai-eyebrow"><Sparkles size={14}/> NOVA INTELLIGENCE · ACQUISITION</div>
          <h1>Prospect AI</h1>
          <p>Identifiez les établissements français qui pourraient avoir besoin d’un site Internet.</p>
        </div>
        <div className="prospect-ai-live"><i/> Scanner prêt</div>
      </header>

      <section className="prospect-ai-hero">
        <div className="prospect-ai-hero-copy">
          <span>DISCOVERY ENGINE</span>
          <h2>Les prochaines opportunités de NOVA commencent ici.</h2>
          <p>Explorez le répertoire Sirene, vérifiez la présence web et qualifiez les établissements avant toute démarche commerciale.</p>
          <div className="prospect-ai-hero-foot"><ShieldCheck size={15}/> Données publiques diffusibles · Aucun e-mail envoyé</div>
        </div>
        <div className="prospect-ai-orbit" aria-hidden="true"><div className="orbit-ring orbit-ring-one"/><div className="orbit-ring orbit-ring-two"/><div className="orbit-core"><Target size={31}/></div><i/><b/></div>
      </section>

      <form className="prospect-ai-scan-card" onSubmit={runScan}>
        <div className="prospect-ai-card-title"><div><span>01 / RECHERCHE</span><h2>Configurer le scanner</h2></div><span className="prospect-ai-source"><Globe2 size={14}/> INSEE Sirene</span></div>
        <div className="prospect-ai-fields">
          <label><span>Ville ou code postal</span><div className="prospect-ai-input"><MapPin size={16}/><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="France entière (laisser vide)" maxLength={60}/></div><small>Ex. Paris, Lyon, 75015 ou 75</small></label>
          <label><span>Code activité NAF (facultatif)</span><div className="prospect-ai-input"><Activity size={16}/><input value={activityCode} onChange={(event) => setActivityCode(event.target.value.toUpperCase())} placeholder="Tous les secteurs" maxLength={6}/></div><small>Ex. 56.10A pour la restauration</small></label>
          <label><span>Nombre de résultats</span><div className="prospect-ai-input"><Target size={16}/><select value={limit} onChange={(event) => setLimit(event.target.value)}><option value="5">5 établissements</option><option value="10">10 établissements</option><option value="15">15 établissements</option><option value="20">20 établissements</option><option value="25">25 établissements</option></select></div><small>Maximum 25 par scan pour ce MVP</small></label>
        </div>
        <div className="prospect-ai-scan-actions"><p><ShieldCheck size={14}/> Les établissements en diffusion partielle sont exclus de la prospection.</p><button type="submit" disabled={loading}>{loading ? <LoaderCircle className="spin" size={17}/> : <Search size={17}/>} {loading ? "Analyse en cours…" : "Lancer le scan"}</button></div>
        {error ? <div className="prospect-ai-error"><CircleAlert size={16}/>{error}</div> : null}
      </form>

      <section className="prospect-ai-metrics">
        <article><span><Target size={17}/></span><div><small>Établissements analysés</small><strong>{number.format(results.length)}</strong><em>{meta ? "Dernier scan" : "En attente du premier scan"}</em></div></article>
        <article><span><Globe2 size={17}/></span><div><small>Aucun site repéré</small><strong>{number.format(noWebsite)}</strong><em>À confirmer avant contact</em></div></article>
        <article><span><CheckCircle2 size={17}/></span><div><small>Site détecté</small><strong>{number.format(websitesFound)}</strong><em>Site public identifié</em></div></article>
        <article><span><Clock3 size={17}/></span><div><small>Non vérifiés</small><strong>{number.format(notChecked)}</strong><em>{meta?.websiteChecks === "not_configured" ? "Clé de recherche web absente" : "Vérification indisponible"}</em></div></article>
      </section>


      <section className="prospect-ai-history">
        <header><div><span>HISTORIQUE</span><h2>Vos derniers scans</h2></div><small>{historyLoading ? "Chargement…" : history.length + " / 20 conservés"}</small></header>
        {history.length ? <div className="prospect-ai-history-list">{history.map((scan) => <button key={scan.id} type="button" className={meta?.scannedAt === new Date(scan.createdAt).toISOString() ? "active" : ""} onClick={() => restoreScan(scan)}><strong>{scan.location || "France entière"}{scan.activityCode ? " · " + scan.activityCode : ""}</strong><span>{scan.resultCount} établissement{scan.resultCount > 1 ? "s" : ""} · {new Date(scan.createdAt).toLocaleString("fr-FR")}</span></button>)}</div> : <p className="prospect-ai-history-empty">{historyLoading ? "Récupération des scans enregistrés…" : "Vos prochains scans seront automatiquement sauvegardés ici."}</p>}
      </section>

      <section className="prospect-ai-results">
        <header><div><span>02 / QUALIFICATION</span><h2>Établissements détectés</h2><p>{meta ? `Source : ${meta.source} · ${new Date(meta.scannedAt).toLocaleString("fr-FR")}` : "Les résultats de votre prochain scan apparaîtront ici."}</p></div><button type="button" className="prospect-ai-export" onClick={exportCsv} disabled={!visible.length}><ArrowDownToLine size={15}/> Exporter CSV</button></header>
        <div className="prospect-ai-filters">
          {[["all","Tous"],["not_found","Sans site repéré"],["found","Site détecté"],["not_checked","Non vérifiés"]].map(([value,label]) => <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{label}</button>)}
          <span>{visible.length} résultat{visible.length > 1 ? "s" : ""}</span>
        </div>
        {loading ? <div className="prospect-ai-empty"><LoaderCircle className="spin" size={22}/> Recherche des établissements dans Sirene…</div> : visible.length ? (
          <div className="prospect-ai-table-wrap"><table className="prospect-ai-table"><thead><tr><th>ÉTABLISSEMENT</th><th>LOCALISATION</th><th>PRÉSENCE WEB</th><th>SCORE</th><th></th></tr></thead><tbody>{visible.map((item) => <tr key={item.siret}><td><strong>{item.name}</strong><small>SIRET {item.siret} · NAF {item.activityCode ?? "—"}</small></td><td>{item.postalCode} {item.city}<small>{item.address}</small></td><td><span className={`prospect-ai-status ${item.websiteStatus}`}>{item.websiteStatus === "found" ? <CheckCircle2 size={13}/> : item.websiteStatus === "not_found" ? <XCircle size={13}/> : <Clock3 size={13}/>} {statusLabel(item.websiteStatus)}</span>{item.websiteUrl ? <a href={item.websiteUrl} target="_blank" rel="noreferrer">Ouvrir le site <ArrowUpRight size={11}/></a> : null}</td><td><strong className="prospect-ai-score">{item.score}/100</strong><small>{item.scoreLabel}</small></td><td><span className="prospect-ai-row-arrow">↗</span></td></tr>)}</tbody></table></div>
        ) : <div className="prospect-ai-empty"><Search size={22}/><strong>{results.length ? "Aucun résultat dans ce filtre" : "Aucun scan effectué"}</strong><span>{results.length ? "Essayez un autre filtre." : "Lancez une recherche pour commencer à identifier des opportunités."}</span></div>}
        {meta?.websiteChecks === "not_configured" ? <div className="prospect-ai-hint"><CircleAlert size={15}/> La recherche Sirene fonctionne, mais la vérification des sites nécessite la variable <code>BING_SEARCH_API_KEY</code>. Sans elle, les sites restent « non vérifiés ».</div> : null}
      </section>

      <footer className="prospect-ai-safety"><ShieldCheck size={16}/><span><strong>Prospection sous contrôle</strong> · Ce module recherche et qualifie uniquement. Aucun e-mail, SMS ou message commercial n’est envoyé. Un futur module de campagne nécessitera une validation explicite.</span></footer>
    </div>
  );
}

# PRIV-01 — Gap privacy pre-pilota e checklist owner/legale

> Binario D · Piano Epic 9 (PRIV-01..04), gate prima di clienti/pilota con
> dati reali. Riferimenti tecnici esistenti: [PRIVACY.md](../../PRIVACY.md)
> (nota tecnica, **non** è l'informativa), [SECURITY.md](../../SECURITY.md),
> [COMMERCIAL.md](../COMMERCIAL.md) §3.
> **Questo documento non è consulenza legale definitiva.** È l'elenco dei
> gap e delle decisioni da far approvare a proprietario e consulente
> competente (privacy/legale) prima che qualsiasi dato reale entri nel
> pilota. Stato al 15/12/2026: DPIA, registro trattamenti, ruoli GDPR
> formalizzati, DPA fornitori e retention completa **non risultano
> approvati**; SEC-01..12 è in revisione (PR #23 draft).

## 1. Ruoli GDPR da decidere (blocca tutto il resto)

Tre modelli possibili, conseguenze diverse su informativa, consensi,
contratti e registro:

| Modello | Titolare | Responsabile | Conseguenze |
|---|---|---|---|
| A. Studio titolare | Coach/studio | Fuel Coach (proprietario) come responsabile ex art. 28 | Serve DPA per ogni studio; informativa dello studio; Fuel Coach tratta solo su istruzioni documentate; è il modello atteso per installazione dedicata B2B |
| B. Fuel Coach titolare | Proprietario Fuel Coach | Fornitori (hosting/DB/email) sub-responsabili | Informativa e consensi Fuel Coach verso atleti; responsabilità diretta su diritti, breach, retention; più semplice da comunicare, più onere |
| C. Contitolarità | Studio + Fuel Coach | — | Accordo di contitolarità ex art. 26 con ripartizione trasparente; complesso, da valutare solo se le finalità sono davvero comuni |

Punti da chiarire col consulente: chi decide finalità/mezzi per ciascuna
categoria (allenamento, dieta, salute, messaggi, analytics, AI); ruolo del
nutrizionista professionista autonomo (titolare autonomo per la sua
attività clinica?); amministratore dell'installazione; atleta che inserisce
dati propri. **Default di lavoro, non decisione:** modello A per il pilota
dedicato, da confermare o ribaltare per iscritto.

## 2. Informativa (artt. 13–14) — contenuti da produrre

Versionata, in italiano chiaro, distinta per atleta e staff, collegata
all'accettazione al primo accesso già presente in app:

- identità e contatti di titolare (e DPO se nominato/valutato necessario);
- finalità per categoria: gestione piano allenamento/nutrizione, diario,
  salute/check-in, messaggi, notifiche, integrazioni, AI, sicurezza/log,
  backup, statistiche pilota aggregate;
- base giuridica per ciascuna finalità (contratto, consenso, consenso
  esplicito art. 9 per salute, legittimo interesse dove sostenibile);
- destinatari/fornitori e trasferimenti extra-SEE (hosting, database,
  email, canali, AI, integrazioni) con garanzie applicabili;
- periodi di conservazione per categoria (sezione 6) o criteri;
- diritti: accesso, rettifica, cancellazione, limitazione, portabilità,
  opposizione, revoca consenso, reclamo al Garante; canale e tempi;
- natura obbligatoria/facoltativa dei dati e conseguenze del rifiuto;
- esistenza di processi automatizzati/AI, logica generale e approvazione
  umana; nessuna decisione esclusivamente automatizzata con effetti
  giuridici/analoghi senza valutazione dedicata;
- modifiche: versionamento e ri-accettazione quando cambia in modo
  sostanziale.

Gap attuale: `PRIVACY.md` descrive il comportamento tecnico ma dichiara di
non sostituire l'informativa del titolare; mancano testi approvati e
coerenza verificata con UI consensi (PRIV-04).

## 3. Consensi separati e granulari

Da raccogliere e registrare (data/ora, versione, testo mostrato, esito,
revoca) — lo staff non accetta per l'atleta:

| Consenso | Oggetto | Default | Effetto revoca da definire/provare |
|---|---|---|---|
| Salute (art. 9, esplicito) | Peso, sonno, FC/HRV, BIA, esami, infortuni, allegati | Off finché non concesso | Blocco nuove scritture sanitarie, lettura staff, destino dati esistenti |
| AI | Invio dati (nome/peso/allergeni/brief) al provider scelto | Off | Nessuna chiamata AI per l'atleta; proposte esistenti restano? |
| Notifiche per canale | Email / Telegram / push / WhatsApp | Off per canale | Stop invii canale, contenuti minimi senza dati clinici |
| Integrazioni per servizio | Strava, Intervals.icu, altri | Off | Revoca token, stop sync, destino dati importati |
| Registrazione sessioni | Note/schermo usabilità | Off | Stop registrazione, cancellazione materiali |
| Citazioni/caso studio | Uso nome/parole/risultati | Off | Rimozione da materiali non ancora pubblicati |
| Revisione formule/protocollo | Revisione pseudonima di dati d'uso e, se concesso, salute da parte di coach osservatore e professionista | Off finché non concesso | Stop nuove revisioni; i dati già aggregati restano solo se previsto |

### 3.1 Separazione dati d'uso / salute e pseudonimizzazione (bozza)

Regola proposta, da approvare col consulente: i **dati d'uso** (accessi,
tempi, passaggi, errori, ticket, minuti staff) e i **dati di salute** (peso,
sonno, HRV/FC, referti, allergie) vivono in insiemi separati e si incrociano
solo per codice pseudonimo (`C1`, `N1`, `A1..A7`), senza nome. La chiave
codici→identità resta fuori dal repository presso il titolare. Il consenso
informato alla revisione è una bozza in
[PIL-01/02 §6.1](PIL-01-02-reclutamento-baseline.md) e non è ancora stato
raccolto. Export e cancellazione seguono la tabella §6, con verifica
dell'esito e dichiarazione dei limiti dei backup; nessun dato reale è stato
trattato.

Verifiche tecniche collegate: HEALTH-01 (revoca operativa), AI-02 (utente
vede cosa esce, provider non elencato non usato), SEC-05/SEC-08 (consenso
salute/connessioni attribuito all'atleta).

## 4. DPA e subfornitori da inventariare

Per ciascun fornitore effettivamente usato nel pilota (non elencare quelli
non attivati): ruolo, dati, sede/trasferimenti, DPA firmato o clausole
standard, sub-responsabili, retention del fornitore, cancellazione a fine
rapporto, misure di sicurezza dichiarate.

Candidati da verificare secondo configurazione reale del pilota:
hosting applicativo (Render o alternativa D-04), database/storage
(Supabase), email (Resend o altro), canali (Telegram/WhatsApp), AI
(provider con chiave personale o account organizzazione, D-07),
integrazioni attività (Strava/Intervals.icu), ricerca alimenti/bibliografica
(Open Food Facts, PubMed, TheMealDB: solo query, da dichiarare), repository/
CI (GitHub: codice, non dati atleti — verificare che resti così), eventuale
monitoraggio errori/uptime.

Gap noti da chiudere: DPA non raccolti in un fascicolo unico; AI con chiave
personale sposta il rapporto col provider sulla persona ma non elimina
l'obbligo di informare l'atleta sui dati che escono; trasferimenti e
retention/training AI da verificare per provider, non presumere.

## 5. Registro dei trattamenti (art. 30) e DPIA (art. 35)

Registro: una riga per trattamento con finalità, categorie interessati/dati,
destinatari, trasferimenti, retention, misure tecniche/organizzative.
Bozza da compilare col consulente, poi mantenere aggiornata a ogni cambio
di fornitore/funzione.

DPIA: presumibilmente necessaria (dati sanitari su larga scala potenziale,
monitoraggio sistematico, nuove tecnologie/AI) — la valutazione di
necessità e il documento spettano a titolare/consulente. Contenuti minimi
da preparare come input tecnico:
- descrizione trattamenti e finalità, necessità/proporzionalità;
- rischi: accesso non autorizzato tra ruoli/studi, export/backup eccessivi,
  chiavi integrazioni, AI/allergeni, notifiche con contenuti sensibili,
  allegati sanitari, perdita stato unico JSON, fornitori extra-SEE;
- misure esistenti dopo SEC-01..12 (permessi server, MFA staff, passkey,
  cifratura selettiva, audit, backup) e misure mancanti con date;
- consultazione DPO se presente; criteri per consultazione preventiva
  Garante se rischio residuo elevato.

## 6. Retention, cancellazione, export

Tabella da approvare (valori = proposta da validare, non policy vigente):

| Categoria | Retention proposta | Cancellazione |
|---|---|---|
| Account e profilo atleta | Durata rapporto + chiusura pilota | Export poi cancellazione scheda |
| Diario/piano/messaggi | Durata rapporto; pilota: fino a rapporto finale + 90 giorni | Cancellazione o anonimizzazione aggregata |
| Salute e allegati | Minimo necessario; allegati finché l'atleta li mantiene | Cancellazione atleta + bucket allegati verificata |
| Consensi e audit | Periodo necessario a prova/responsabilità (da legale) | Cap/retention audit dichiarati (SEC-12) |
| Snapshot backup DB | 14 giorni (configurazione nota) | Rotazione automatica dichiarata in informativa |
| Backup giornaliero Storage | 30 giorni (configurazione nota) | Idem; limite: cancellazione atleta non riscrive subito i backup |
| Export manuali admin | Solo necessità documentata | Registro export, distruzione copie |
| Log tecnici/IP | Breve, definito | Rotazione |
| Token integrazioni/AI | Fino a revoca | Cancellazione token alla revoca (da provare) |
| Dati presso fornitori | Secondo DPA | Richiesta cancellazione a fine rapporto |

Prove richieste (PRIV-02): cancellazione QA verificabile inclusi allegati e
token; export atleta completo e leggibile; dichiarazione onesta dei limiti
(backup già esportati, copie presso fornitori, tempi di propagazione).

## 7. Allegati sanitari, backup e staging

- Allegati (referti/visite): tipi/dimensione ammessi, accesso solo ruoli
  autorizzati, bucket privato, **bytes esclusi dai backup di stato noti**:
  definire backup/restore allegati o dichiarare il limite in informativa e
  contratto (HEALTH-03). Antivirus/scansione da valutare.
- Backup: copia esterna automatica fuori dal fornitore DB, cifratura,
  restore isolato misurato su installazione separata (non solo restore in
  produzione), prova periodica registrata.
- Staging: ambiente separato con database e account QA propri, dati
  sintetici; mai dati reali di pilota copiati in staging senza base e
  minimizzazione approvate.
- Segreti: chiavi solo su server, rotazione pianificata, attenzione alla
  chiave di sigillatura derivata e agli effetti di rotazione su segreti/
  campi sanitari cifrati; export senza segreti (SEC-10/11).

## 8. Procedura breach (PRIV-03)

Da scrivere e simulare prima del pilota:
1. Rilevazione e contenimento (revoca sessioni/chiavi, manutenzione).
2. Valutazione rischio per interessati; registro violazioni interno.
3. Notifica Garante entro 72 ore se ricorrono i presupposti; comunicazione
   agli interessati se rischio elevato; chi decide e chi firma secondo
   ruolo GDPR scelto (sezione 1).
4. Comunicazione a studio/atleti: modello trasparente, niente minimizzazioni.
5. Post-mortem, misure correttive, aggiornamento DPIA/registro.
Contatti, sostituti e canale fuori-app da nominare; simulazione su tavolo
con esito registrato.

## 9. Checklist owner / legale (gate pre-pilota)

Proprietario:
- [ ] D-02 repository pubblico/privato decisa e documenti allineati.
- [ ] D-03 canale app chiusa e D-04 hosting pilota decisi (impatto fornitori).
- [ ] Modello ruoli GDPR scelto (sezione 1) e registrato in DECISIONI.md.
- [ ] Responsabile supporto/incidenti nominato con contatti.
- [ ] Budget consulenza legale/privacy e tempi compatibili con baseline.

Consulente (revisione e approvazione scritta):
- [ ] Informativa atleta/staff e testi consensi separati.
- [ ] Registro trattamenti e valutazione DPIA (necessità + documento).
- [ ] DPA/subfornitori e trasferimenti extra-SEE.
- [ ] Retention/cancellazione/export e limiti backup/allegati.
- [ ] Procedura breach e modelli di notifica/comunicazione.
- [ ] Contratto pilota/founding, responsabilità professionale coach/
      nutrizionista, clausole AI e integrazioni (COM-03).
- [ ] Valutazione DPO e, se applicabile, adempimenti sanitari/professionali.

Tecnico (binari A/C, prove su SHA candidato):
- [ ] SEC-01..12 chiusa in revisione; permessi/consensi provati per ruolo.
- [ ] Staging separato, backup esterno, restore isolato allegati inclusi
      o limite dichiarato, monitoraggio con avviso ricevuto.
- [ ] Cancellazione/export QA verificati; revoche consensi/token provate.
- [ ] Nessun dato reale in Git, log, staging o strumenti di supporto.

**Regola di gate:** pilota con dati reali solo con tutte le voci P0
spuntate o con eccezioni scritte, motivate e accettate dal proprietario
dopo parere del consulente. Le eccezioni non si deducono dal silenzio.

## Collegamenti
- [STATO.md](STATO.md) · [PIL-01/02](PIL-01-02-reclutamento-baseline.md) ·
  [COM-01](COM-01-packaging-founding.md) · [PRIVACY.md](../../PRIVACY.md) ·
  [COMMERCIAL.md](../COMMERCIAL.md)

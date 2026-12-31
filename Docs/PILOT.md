# Fuel Coach — prova assistita e pilota commerciale

Stato: protocollo pronto; reclutamento, sessioni reali, consensi firmati e accordi non ancora eseguiti. Registro di validazione delle formule in [FORMULE-E-SOGLIE.md](FORMULE-E-SOGLIE.md) e fixture **solo sintetiche** in [fixture-sintetiche-formule.json](pilota/fixture-sintetiche-formule.json): verificano il codice e i casi di astensione, non sostituiscono la validazione scientifica o professionale, che resta bloccata. Metriche aggregate disponibili solo staff in `/api/product/pilot`: atleti attivi 7 giorni e tasso, mediana giorni di diario, giorni adattati confermati, focus scelti, tempi autovalutati per attività.
Non sono stati inventati partecipanti, osservazioni, prezzi o risultati.

## Prova di usabilità (punto 14)

Cinque atleti, un coach osservatore, 20–30 minuti ciascuno. Servono disponibilità
reali e consenso alla prova; usare profili sintetici per errori, cancellazioni e
situazioni cliniche. Non registrare schermo o dati sanitari senza consenso.

1. Trovare le indicazioni del giorno e spiegarle a voce.
2. Registrare un alimento e una porzione abituale: obiettivo meno di 30 secondi.
3. Ripetere un pasto, trovare un alimento preferito e interpretarne la fonte.
4. Trovare il piano gara e distinguere bozza da approvazione.
5. Scrivere al coach; spiegare cosa fare quando un salvataggio fallisce.
6. Attivare consapevolmente la coda offline, registrare acqua senza rete,
   riconoscere lo stato in attesa e sincronizzare una volta tornati online.

Per ogni attività misurare secondi, completamento senza aiuto, errori, richieste
di aiuto e facilità 1–5. Annotare parole esatte e passaggi osservati, senza
interpretarli come diagnosi. Da Profilo è possibile inviare un'autovalutazione
volontaria al coach; non sostituisce l'osservazione della sessione.

Matrice: Safari su iPhone reale, Chrome Android, desktop con sola tastiera,
zoom 200%, testo ingrandito e movimento ridotto. La CI prova Chromium e WebKit:
WebKit sul runner non certifica l'esperienza su un iPhone reale.

Usare `test/usability-template.csv` per i risultati. Non committare risultati
personali: conservarli nel canale concordato con il titolare.

## Pilota (punto 15)

Assunzione operativa: un'installazione dedicata, **un coach osservatore,
cinque atleti, quattro settimane**. Nessuna sottoscrizione o spesa attivata
automaticamente. Il protocollo operativo completo (criteri di inclusione ed
esclusione, consenso informato alla revisione in bozza non approvata,
onboarding, metriche e baseline, raccolta del feedback, gestione degli
incidenti, separazione tra dati d'uso e dati di salute, pseudonimizzazione e
cancellazione, modello di rapporto finale) è in
[PIL-01/02](pilota/PIL-01-02-reclutamento-baseline.md); il registro operativo
è in [template-registro-pilota.md](pilota/template-registro-pilota.md) e i
gap privacy in [PRIV-01](pilota/PRIV-01-gap-pre-pilota.md). Le fixture delle
formule sono esclusivamente sintetiche e non contengono dati reali; nessun
partecipante è stato reclutato, nessun consenso è stato raccolto, nessuna
sessione è stata eseguita e nessuna validazione professionale è dichiarata.

- Settimana 0: responsabili nominati, contatto di supporto reale, informativa e
  ruoli GDPR verificati, conservazione e uscita dal pilota concordate, test
  backup/ripristino, monitor e accessi; valutare hosting sempre acceso.
- Settimana 1: onboarding osservato e misurazione iniziale del tempo del coach.
- Settimane 2–3: uso reale, due colloqui brevi, classificazione dei problemi e
  registrazione delle decisioni settimanali.
- Settimana 4: confronto dei tempi, interviste, disponibilità a pagare con una
  proposta concreta decisa dal titolare, decisione continua/correggi/ferma.

Criteri da concordare prima del via: almeno 4/5 atleti attivi in tre settimane
su quattro; registrazione pasto mediana sotto 30 secondi; riduzione del tempo
settimanale del coach rispetto alla misura iniziale; nessun problema critico
aperto su perdita dati, isolamento o accesso; backup e cron verificati.
L'attività mostrata in Inbox è un conteggio di registrazioni, non adesione certa
al piano né una prova di efficacia clinica.

Prezzi, promessa di assistenza, responsabilità sanitarie, contratti, DPIA e
fatturazione richiedono decisioni e verifica professionale del titolare. Il
software non dichiara questi passaggi completati. Nessun utente è stato
contattato e nessuna comunicazione commerciale è stata inviata.

## Canale esterno (punto 12)

Scelta per il pilota: sola email, oltre ai messaggi già presenti nell'app.
Email, Telegram e WhatsApp risultavano non configurati alla verifica iniziale.
Preparare un mittente e dominio verificati nel proprio account Resend; impostare
su Render `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`. Le chiavi non
vanno in chat o nel repository. Alternative già supportate in `mailer.js`.

Dopo la configurazione: autorizzare l'indirizzo di prova, inviare dal pannello
Canali un messaggio privo di dati sanitari, controllare stato di consegna e
ricezione effettiva. Provare preferenze, fasce di silenzio e disiscrizione.
Il recap contiene solo una richiesta di aprire l'app, senza contenuti clinici.
La consegna simulata nei test non vale come prova della casella reale.

# Lavorare su Fuel Coach

1. Leggere [PIANO-AGENTI-ULTRACOMPLETO.md](Docs/PIANO-AGENTI-ULTRACOMPLETO.md), [AGENT-HANDOFF.md](Docs/AGENT-HANDOFF.md) e il registro [audit/STATE.md](audit/STATE.md). Il piano ultracompleto contiene attività, dipendenze, prove di accettazione e registro stato per completare il progetto. Il commit del ramo di lavoro, il commit di `main` e la versione live sono informazioni distinte.
2. Controllare ramo, upstream e stato del checkout prima di modificare o sincronizzare. Usare un ramo dedicato. Il merge su `main` avvia il deploy Render: procedere al rilascio solo con l’autorizzazione e le prove del commit candidato.
3. Per sviluppare senza accesso Internet usare `npm run offline`. Il server resta sul PC, con fixture e archivio propri. I dati del collaudo, le credenziali locali e i log non entrano in Git.
4. Conservare permessi e proprietà lato server. Verificare almeno il ruolo interessato, un ruolo che può consultare e un ruolo che deve essere escluso. Per UI, verificare anche 320 px, navigazione da tastiera, focus, stati vuoti ed errori.
5. Pubblicare sul ramo remoto codice, prove e handoff insieme. Annotare cosa resta da verificare. La CI manuale va eseguita sullo SHA proposto per il merge.
6. Usare [SVILUPPO-E-ALLINEAMENTO.md](Docs/SVILUPPO-E-ALLINEAMENTO.md) per GitHub, FreeMilk, Render, Supabase e Resend. Riconciliare le modifiche a schema e configurazione nell’ambiente corretto. Le chiavi e i dati privati restano nei sistemi che li custodiscono.
7. Per il redesign aprire i [sei mockup originali](Docs/mockup/README.md) e seguire il collaudo visivo per ruolo e larghezza. Collegare nella PR le catture dell’app e indicare ogni scostamento visivo residuo.

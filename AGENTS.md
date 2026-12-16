# Lavorare su Fuel Coach

1. Partire da [AGENT-HANDOFF.md](Docs/AGENT-HANDOFF.md) e dalla [guida agli ambienti](Docs/SVILUPPO-E-ALLINEAMENTO.md#ambienti-e-quando-usarli). Per la tranche in corso consultare la relativa PR, il [piano di completamento](Docs/PIANO-AGENTI-ULTRACOMPLETO.md) e [audit/STATE.md](audit/STATE.md). Verificare separatamente il commit del ramo, `main` e il commit live.
2. Controllare ramo, upstream e stato del checkout prima di modificare o sincronizzare. Usare un ramo dedicato. Il merge su `main` avvia il deploy Render: procedere al rilascio solo con l’autorizzazione e le prove del commit candidato.
3. Per sviluppare senza accesso Internet usare `npm run offline`. Il server resta sul PC, con fixture e archivio propri. I dati del collaudo, le credenziali locali e i log non entrano in Git.
4. Conservare permessi e proprietà lato server. Verificare almeno il ruolo interessato, un ruolo che può consultare e un ruolo che deve essere escluso. Per UI, verificare anche 320 px, navigazione da tastiera, focus, stati vuoti ed errori.
5. Pubblicare sul ramo remoto codice, prove e handoff insieme. Annotare cosa resta da verificare. La CI manuale va eseguita sullo SHA proposto per il merge.
6. Usare [SVILUPPO-E-ALLINEAMENTO.md](Docs/SVILUPPO-E-ALLINEAMENTO.md) per GitHub, FreeMilk, Render, Supabase e Resend. Riconciliare le modifiche a schema e configurazione nell’ambiente corretto. Le chiavi e i dati privati restano nei sistemi che li custodiscono.
7. Per il redesign aprire i [sei mockup originali](Docs/mockup/README.md) e seguire il collaudo visivo per ruolo e larghezza. Collegare nella PR le catture dell’app e indicare ogni scostamento visivo residuo.

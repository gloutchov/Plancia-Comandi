# Mappa del repository / Repository map

## Italiano

Questa mappa descrive la struttura dei sorgenti di Plancia Comandi **0.6.2**, le responsabilità dei moduli e i file generati. Aggiornarla quando cambiano sorgenti, comandi, test, workflow o documentazione.

**Sommario**

- [1. Struttura ASCII](#1-struttura-ascii)
- [2. Flusso e responsabilità](#2-flusso-e-responsabilità)
- [3. Comandi e verifiche](#3-comandi-e-verifiche)
- [4. File locali e generati](#4-file-locali-e-generati)

### 1. Struttura ASCII

```text
Plancia-Comandi/
|-- README.md                         Presentazione e avvio IT/EN
|-- ISTRUZIONI.md                     Manuale italiano
|-- INSTRUCTIONS.md                  Traduzione completa inglese
|-- QUICK-START_Desktop.md            Avvio rapido desktop IT/EN
|-- SECURITY_MODEL.md                Controlli e limiti di sicurezza IT/EN
|-- PLAN.md                          Piano e verifiche IT/EN
|-- MAP.md                           Questa mappa IT/EN
|-- AGENTS.md                        Regole operative per maintainer e agenti
|-- STARTUP_PREFERENCES_HOME.md      Preferenze HOME del progettista, con appendice per gli agenti cloud; non è documentazione del repository
|-- LICENSE                          Apache License 2.0
|-- package.json                     Versione, dipendenze e script npm canonici
|-- package-lock.json                Risoluzione riproducibile delle dipendenze
|-- .gitignore                       Esclusioni per output, dipendenze, log, ambienti e chiavi private
|-- electron-builder.json5           Target e contenuti dei pacchetti
|-- vite.config.ts                   Server locale, CSP di sviluppo e bundle main/preload/renderer
|-- vite.site.config.ts              Anteprima landing separata da plugin e CSP Electron
|-- vitest.config.ts                 Unit test in ambiente Node
|-- tsconfig.json                    Controllo TypeScript applicativo
|-- tsconfig.node.json               Configurazione TypeScript per Vite
|-- index.html                       Documento HTML del renderer; la CSP è iniettata dal plugin Vite
|-- config/
|   `-- app.config.json              Limiti di appunti, trascinamento, input e pattern
|-- native/win-launch/plancia-win-launch.c  Token WRITE_RESTRICTED e Job senza breakaway; la sessione scrive nella cartella scelta, lo smoke non è pacchettizzato
|-- electron/
|   |-- main.ts                      Finestra, lifecycle, IPC, CSP, notifiche, demo
|   |-- caffeine.ts                  Blocco dello standby automatico legato alle sessioni
|   |-- permissions.ts              Negazione di controlli e richieste Chromium
|   |-- legacyIpc.ts                 Registrazione dei canali IPC precedenti a M1
|   |-- preload.ts                   Bridge API dedicato al renderer
|   |-- editMenu.ts                  Menu applicazione, editing e Vista senza reload/DevTools
|   |-- clipboardIpc.ts              Lettura e scrittura degli appunti
|   |-- customPatterns.ts            Worker unico, coda limitata, timeout e fallback M7
|   |-- customPatternWorker.ts       Programma worker statico incluso nel bundle main
|   |-- sessions.ts                  Creazione/chiusura PTY; su Windows useConptyDll e taskkill /T /F prima di pty.kill
|   |-- projectIsolation.ts          Avvio M44 con Seatbelt o Docker e rilascio delle risorse
|   |-- projectIsolationCommands.ts  Limiti e argomenti dei comandi nativi Seatbelt
|   |-- projectWorkspaces.ts         Copia Git e gestione dei volumi APFS persistenti
|   |-- projectDocker.ts             Contenitore locale senza rete e verifica gRPC FUSE
|   |-- windowsIsolationProbe.ts     Lettura Windows di CurrentBuild e UBR per offrire la scrittura di progetto; niente probe MXC, WSL o Docker
|   |-- settings.ts                  Preferenze, default, validazione e migrazione
|   |-- initialLocale.ts             Prima lingua di sistema, fallback EN e override salvato
|   |-- settingsFile.ts              Lettura limitata, recupero .bak, blocco scritture e migrazione
|   |-- privateFile.ts               File regolari, temporanei esclusivi, fsync e rename
|   |-- diagnostics.ts               Log locali limitati con soli metadati consentiti
|   |-- startupFailure.ts            Avviso IT/EN, diagnostica consentita e uscita 1 differita
|   |-- windowsAppIdentity.ts        Identità Windows distinte per sviluppo e pacchetti
|   |-- shells.ts                    Rilevamento delle shell per piattaforma
|   |-- children.ts                  Snapshot cancellabili, timeout ed errori PowerShell terminanti
|   |-- childPolling.ts              Unico polling condiviso, scadenze, backoff e annullamento
|   `-- screen.ts                    Parser terminale headless per lo schermo
|-- src/
|   |-- main.tsx                     Ingresso React e import degli stili
|   |-- App.tsx                      Coordinamento workspace, sessioni e dialoghi
|   |-- env.d.ts                     Tipi del bridge window.plancia
|   |-- styles.css                   Layout, temi e componenti
|   |-- termTheme.ts                 Palette dei terminali
|   |-- shortcuts.ts                 Riconoscimento delle scorciatoie
|   |-- shortcuts.test.ts            Test di copia, incolla e Ctrl+C
|   |-- useSessionStatus.ts          Snapshot, orologio e osservazioni delle sessioni
|   |-- terminalStream.ts            Ordine snapshot/output e deduplica per sequenza M28
|   |-- terminalStream.test.ts       Race di parsing, query frammentate, input e chiusura
|   |-- terminalEdit.ts              Copia, incolla/drop, limite e controllo multilinea comune
|   |-- pasteConfirmation.ts         Una decisione, destinatario e invalidazione delle letture tardive
|   |-- pasteConfirmation.test.ts    Annullamento, richieste sovrapposte e revisione
|   |-- terminalPaste.test.ts        Conferma/annulla, limiti, protocollo Modifica e ciclo di vita
|   |-- terminalEdit.test.ts         Test di deduplica, sequenza acc/key, gesto orfano e tetto FIFO
|   |-- terminalEdit.powershell.test.ts Test dei percorsi Unicode in drop e immagini incollate
|   |-- terminalEdit.fish.test.ts     Test fish per drop, immagini, limiti e testo libero
|   |-- test/
|   |   |-- fishQuoting.ts           Percorsi sintetici e attese per gli escape fish
|   |   |-- powershellQuoting.ts     Casi sintetici e bridge appunti finto per i test PowerShell
|   |   |-- powershellNativeTransport.ts Protocollo base64 UTF-8 e validazione dei report nativi
|   |   `-- powershellNativeTransport.test.ts Test di Unicode, separatori e report non validi
|   |-- cx.ts                        Helper per nomi di classi CSS
|   |-- scrollbarFit.ts             Larghezza reale della scrollbar per Fit 0.11, senza righello
|   |-- scrollbarFit.test.ts        Calcolo della larghezza e assenza del righello
|   |-- components/
|   |   |-- Sidebar.tsx              Elenco sessioni e coordinamento della rinomina
|   |   |-- SessionRow.tsx           Scheda compatta e apertura dei dettagli per sessione
|   |   |-- SessionStatus.tsx        Badge, istante valido e dettaglio della stima
|   |   |-- TerminalView.tsx         xterm, resize, scrollbar, clipboard e collegamenti
|   |   |-- TerminalMenu.tsx         Menu contestuale Copia e Incolla
|   |   |-- PasteConfirmationDialog.tsx Conferma IT/EN, focus confinato e Annulla iniziale
|   |   |-- LayoutSwitcher.tsx       Icone delle quattro viste
|   |   |-- NewSessionDialog.tsx     Scelta nome, shell e cartella
|   |   |-- SettingsDialog.tsx       Preferenze e parametri del rilevamento
|   |   `-- ConfirmDialog.tsx        Conferma di chiusura di una sessione
|   `-- shared/
|       |-- types.ts                 Contratti dati condivisi
|       |-- i18n.ts                  Dizionari IT/EN e testi delle scorciatoie
|       |-- paths.ts                 Abbreviazione visiva dei percorsi
|       |-- appConfig.ts             Validazione della configurazione centrale
|       |-- ptyProbe.ts              Percorsi di pty.node, prebuild compresa
|       |-- startupTrace.ts          Traccia opt-in solo in sviluppo
|       |-- developmentOptions.ts    Dieci variabili ignorate nei pacchetti
|       |-- developmentOptions.test.ts Matrice sviluppo/pacchetto e alias
|       |-- startupFailure.test.ts   Lingue, privacy e uscita anche dopo errori degli effetti
|       |-- appConfig.test.ts        Test della configurazione, default e budget childPolling
|       |-- caffeine.test.ts         Blocco singolo, rilascio e uscita
|       |-- childPolling.test.ts     Timer finti: nessuna sessione, intervalli, backoff e annullamento
|       |-- children.test.ts         Adapter con comandi simulati, errori, parsing e AbortSignal
|       |-- sessionChildPolling.test.ts  PTY simulate, avviso, recupero e ciclo di vita
|       |-- shellQuote.ts            Quotatura dei percorsi per la shell
|       |-- shellQuote.test.ts       Test POSIX, fish, PowerShell Unicode e cmd
|       |-- shellDetection.test.ts   Rilevamento simulato dei quattro percorsi fish, senza shell reali
|       |-- shellQuote.native.test.ts Confronto API e round-trip PowerShell 5.1/7 senza autoload di moduli, file UTF-8/base64 e diagnosi della fase, condizionato alla piattaforma
|       |-- pasteSafety.ts           Decisione pura: LF/CR e bracketed paste effettivo
|       |-- pasteSafety.test.ts      Una riga, a capo finale, LF/CR e modalità protetta
|       |-- drop.ts                  Scelta tra percorsi e testo trascinati
|       |-- drop.test.ts             Test del trascinamento
|       |-- layout.ts                Abilitazione viste e sessioni visibili
|       |-- layout.test.ts           Test delle viste
|       |-- navigation.ts            Decisione di blocco delle navigazioni
|       |-- navigation.test.ts       Test delle navigazioni consentite
|       |-- csp.ts                   Policy CSP di produzione e di sviluppo
|       |-- csp.test.ts              Test della policy, senza eval e senza host remoti
|       |-- ipcSender.ts             WebContents, mainFrame e documento atteso
|       |-- legacyIpc.ts             Mittente e payload degli IPC precedenti a M1
|       |-- ipcSender.test.ts        Frame/URL mancanti, disposti, estranei e spoofing
|       |-- ipcRegistration.test.ts  Negativi sui 16 gestori con effetti simulati
|       |-- permissions.test.ts      Entrambi gli handler, anche tipi sconosciuti
|       |-- legacyIpc.test.ts        Test negativi isolati per mittente estraneo e payload invalido
|       |-- settingsForm.ts          Numeri del dialogo e aggiornamento delle impostazioni
|       |-- settingsForm.test.ts     Test di 1e400 e di un aggiornamento nullo
|       |-- settingsStore.test.ts    File temporanei, corruzione, limiti, guasti e interruzioni reali
|       |-- initialLocale.test.ts    Lingue di sistema, ripieghi e preferenze persistenti isolate
|       |-- diagnostics.test.ts      Redazione, rotazione, errori PTY/IPC e testi localizzati
|       |-- diagnosticMessages.ts    Codici di avviso ed errori senza testo nativo nella UI
|       |-- textLimit.ts             Taglio del testo senza spezzare un'emoji
|       |-- textLimit.test.ts        Test dell'emoji a cavallo del limite
|       |-- applicationMenu.test.ts Test menu IT/EN, tre piattaforme e modalità sviluppo/pacchetto
|       |-- nativeInstall.test.ts    Test della scelta prebuild Windows o ricompilazione
|       |-- sessionLimits.test.ts    Limiti/timeout, clamp, backlog e messaggio IT/EN
|       |-- clipboardImages.ts       Salvataggio e pulizia delle immagini
|       |-- clipboardImages.test.ts  Test di percorso, permessi e pulizia
|       |-- customPatternText.ts     Copia limitata e selezione delle righe per il worker
|       |-- customPatternText.test.ts Test dei limiti e dei contesti 10/12 righe
|       |-- customPatterns.test.ts    Worker reali: regex patologiche, coda, cancellazione e recupero
|       |-- status.ts                Logica pura di rilevamento e notifiche
|       |-- sessionFreshness.ts      Età, revisioni e ultima valutazione valida
|       |-- sessionFreshness.test.ts Test di ordinamento, clock, scadenza e recupero
|       `-- status.test.ts           Test della logica pura
|-- .github/
|   |-- dependabot.yml              Aggiornamenti mensili npm e GitHub Actions; non è un workflow
|   `-- workflows/
|       |-- package-macos.yml         Packaging macOS manuale, eseguito per v0.3.0
|       `-- package-windows.yml      Packaging Windows manuale, eseguito per v0.3.0
|-- scripts/
|   |-- demo-codex.sh                 Simulazione Bash busy/attention/idle
|   |-- check-site.mjs                Controllo landing, CNAME/metadati, dizionari, risorse, CSP e link
|   |-- site-releases.test.ts        Test metadati latest, errori, limiti e fallback della landing
|   |-- site-preferences.test.ts      Test di lingua, tema, storage bloccato e valori invalidi
|   |-- inspect-package.mjs          Confronto bundle ASAR, contenuti distribuiti e hash di conpty.dll e OpenConsole.exe
|   |-- install-native.d.mts        Tipi dello script, usati dai test
|   |-- install-native.mjs          Postinstall: prebuild Windows, sonda macOS o rebuild
|   |-- macos-prebuild.mjs          Architettura, caricamento Electron e permesso helper
|   |-- macos-prebuild.d.mts        Contratto della sonda di compatibilità
|   |-- macos-prebuild.test.ts      Casi negativi ABI/architettura/file/permessi/ambiente
|   |-- smoke-macos-prebuild.mjs    Installazione pulita sintetica senza compilatore e PTY reale
|   |-- probe-m44-git.mjs          Sonda macOS di Git e hard link; --apfs verifica la persistenza dopo lo smontaggio
|   |-- mac-unpacked-paths.mjs       Trova l'unico .app e legge CFBundleExecutable
|   |-- package-macos-cli.mjs        Avvio di electron-builder per macOS
|   |-- package-macos.mjs            Opzioni macOS arm64, DMG e ZIP, senza firma
|   |-- packaged-app-names.mjs       Nomi con spazio e compatibilità dei lettori storici
|   |-- packaged-app-names.test.ts   Nomi reali del builder, ICO e selezione del binario fuse
|   |-- configured-windows-exe.mjs   Nome EXE dal checkout sorgenti per il workflow Windows
|   |-- smoke-windows-name-upgrade.ps1  Solo runner ospitato: upgrade 0.3.1, nomi, collegamenti, rimozione e preferenze
|   |-- package-macos.test.ts        Test delle opzioni e del percorso dell'app
|   |-- package-windows.mjs          Opzioni Windows per electron-builder, senza shell
|   |-- package-windows.test.ts      Test dei booleani e dei nomi degli artifact
|   |-- packaging-globs.test.ts      API pubbliche minimatch dei due consumer di packaging
|   |-- packaging-semver.test.ts     API e versione semver risolte da app-builder-lib
|   |-- smoke-custom-patterns.mjs    Smoke M7 del pacchetto: timeout, avvisi, bridge e recupero
|   |-- fixtures/                    Main/preload statici per lo smoke renderer M28
|   |-- smoke-terminal-geometry.mjs  M29: geometria, rotella, barra, viste/font e buffer sintetici
|   |-- smoke-window-chrome.mjs     M31: regioni drag/no-drag e controlli; prova nativa interattiva
|   |-- smoke-initial-locale.mjs    M33: otto primi avvii reali su gemello, lingue/temi e override
|   |-- smoke-windows-icon.mjs       Identità e icone native Windows sul gemello, senza installazione
|   |-- windows-icon-probe.ps1       Lettura proprietà Shell e confronto pixel delle icone HWND
|   |-- windows-icon-probe.test.ts   Isolamento da moduli PowerShell esterni con modulo sintetico
|   |-- window-chrome-regions.mjs    Asserzioni CSS distinte macOS/Windows, senza input nativo
|   |-- window-chrome-regions.test.ts Test regressione Windows e casi negativi dei controlli
|   |-- smoke-terminal-stream.mjs    Renderer sintetico: DA/OSC, viste, avvisi e freschezza IT/EN
|   |-- smoke-session-disclosure.mjs  Schede, tastiera, accessibilità e layout nella sonda del renderer
|   |-- smoke-multiline-paste.mjs     M36: appunti sintetici, conferma, focus e renderer/ASAR
|   |-- smoke-terminal-protocol.mjs  Query DA/OSC su PTY nativa nello smoke full da 0.3.10
|   |-- smoke-driver.mjs             Ambiente ereditato, profilo isolato e debugger loopback
|   |-- smoke-development-flags.mjs  Sonde delle dieci variabili, senza bypass nel prodotto
|   |-- smoke-development-flags.test.ts Soglia versione e rilevamento scritture vietate
|   |-- smoke-startup-failure.mjs    Guasti sintetici: IT/EN, 10 casi precoci Windows, stderr e uscita 1
|   |-- smoke-worker.mjs             Default worker non debug e handshake ConPTY di prova
|   |-- smoke-worker.test.ts         Regresso con inspector e opzioni worker esplicite
|   |-- smoke-report.mjs             Report di errore con metadati consentiti e limitati
|   |-- smoke-report.test.ts         Redazione dei contenuti e limite 32 richieste
|   |-- smoke-driver.test.ts         Ambiente isolato e scoperta debugger senza stderr
|   |-- smoke-security.mjs           IPC reale, permessi e CSP sul pacchetto
|   |-- smoke-macos-formats.mjs      ZIP in percorso con tilde, DMG readonly, ispezione e smoke
|   |-- smoke-settings.mjs           Smoke M8: guasto salvataggio, avvisi IT/EN e recupero
|   |-- electron-fuses.mjs           Valori dei nove fuse, gemello aperto e catena SHA-256
|   |-- electron-fuses.test.ts       Flip su una copia di Electron e legame del manifest
|   |-- after-pack-fuses.mjs         Copia il gemello e accende i fuse nel pacchetto
|   |-- smoke-fuses.mjs              Lettura dei fuse e prove negative sul binario di release
|   |-- fuse-smoke-cases.mjs         Esito di ELECTRON_RUN_AS_NODE e dettaglio dell'uscita
|   |-- check-fuse-wires.mjs         Stampa e verifica i fuse di release e gemello
|   |-- diagnose-fuse-variants.mjs   Avvio pulito con un fuse acceso e lettura INTEGRITY
|   |-- asar-integrity-resource.mjs  Risorsa Windows INTEGRITY e hash dell'header ASAR
|   |-- fuse-smoke-launch.mjs        Stesso profilo di smoke-package, chiusura e coda dei log
|   |-- fuse-smoke-launch.test.ts   Pulizia limitata al binario di prova, istanze esistenti preservate
|   |-- check-mac-bundles.mjs        Firma ad hoc e fuse di default del gemello, prima dello smoke
|   |-- prepare-open-fuse-twin.mjs   Gemello ricavato dal binario finale, fuse riportati ai default
|   |-- assert-release-fuses.mjs     Fuse sull'exe: diretto se ha il sentinel, altrimenti exe estratto dal portable
|   |-- windows-package-exe.mjs      Estrae EXE attuale o storico dal wrapper 7z del portable
|   |-- conpty-orphans.mjs           Chiusura ConPTY con figlio e controllo degli orfani
|   |-- conpty-orphans.test.ts       Tabella dei processi e rifiuto non gestito
|   |-- verify-sha256-manifest.mjs   Il manifest nomina i file appena misurati
|   `-- smoke-package.mjs            Smoke nativo isolato di un pacchetto, full o release
|-- build/
|   |-- icon.png                     Icona Linux e della finestra, PNG 1024
|   |-- icon.ico                     Icona Windows, 16, 24, 32, 48, 64, 128 e 256
|   `-- icon.icns                    Icona macOS, contenuto 824 su tela 1024
|-- public/
|   `-- icon.png                     Copia identica di build/icon.png, usata dalla sidebar
`-- docs/
    |-- index.html                   Landing statica IT/EN, entry point Pages
    |-- site.css                     Layout responsive, temi e controlli accessibili
    |-- preferences.js               Lingua e tema prima del primo rendering
    |-- i18n.js                      Dizionari della landing IT/EN
    |-- releases.js                  Metadati GitHub limitati e download verificati per piattaforma
    |-- site.js                      Galleria, traduzioni, link al manuale e comandi
    |-- .nojekyll                    Pubblicazione statica senza trasformazioni Jekyll
    |-- assets/
    |   |-- icon.png                 Copia identica dell’icona PNG in build/
    |   `-- icon.ico                 Copia identica della favicon ICO in build/
    `-- screenshots/
        |-- plancia-dark.png         Esempio della vista scura
        |-- plancia-light.png        Esempio della vista chiara
        |-- plancia-settings.png     Impostazioni in italiano
        |-- plancia-dark-en.png      Vista scura in inglese
        |-- plancia-light-en.png     Vista chiara in inglese
        |-- plancia-settings-en.png  Impostazioni in inglese
        |-- plancia-caffeine-light.png     Caffeine in italiano, tema chiaro
        |-- plancia-caffeine-dark.png      Caffeine in italiano, tema scuro
        |-- plancia-caffeine-light-en.png  Caffeine in inglese, tema chiaro
        |-- plancia-caffeine-dark-en.png   Caffeine in inglese, tema scuro
        `-- capture.json            Versione, ambiente, isolamento e SHA-256 delle catture
```

`.github/dependabot.yml` configura gli aggiornamenti di versione mensili per npm nella radice e per le GitHub Actions di `package-macos.yml` e `package-windows.yml`. Non è un workflow, non cambia trigger o permessi e non modifica le dipendenze. `.github/workflows/package-windows.yml` ha un solo job Windows avviabile manualmente, senza trigger push/PR o pubblicazione automatica. È predisposto per costruire installer e portabile con nomi distinti, controlli sul runner e checksum. La run `43226304320` ha prodotto i pacchetti Windows della release v0.3.0 e ha verificato anche il portable e l'app installata. Lo step di packaging chiama `scripts/package-windows.mjs` dal checkout del workflow, così PowerShell non riceve `-c.*` né `--config.*`. `.github/workflows/package-macos.yml` è solo manuale, sul runner `macos-15`, e ha costruito i DMG e ZIP ARM64 non firmati della release [v0.3.0](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.0) nella run `43257940568`; smoke e ispezione hanno riguardato solo l'app scompattata. macOS ARM64 della release `v0.2.0` è stato costruito e provato localmente. La landing C4 è in `docs/`, con sorgente di pubblicazione `main:/docs`. Non è aggiunto un workflow al repository: il deploy Pages gestito da GitHub sarà necessario dopo le approvazioni. `.nojekyll` conserva i file statici; le risorse usano percorsi relativi. `config/app.config.json` è la configurazione centrale dei limiti di appunti, trascinamento e input; le preferenze di interfaccia restano in `settings.json`, fuori dal checkout. Alcuni altri limiti restano costanti nei moduli, come documentato nel modello di sicurezza. P2 è completata tramite C33/C37 per decisione del progettista; ulteriori centralizzazioni richiedono una nuova decisione.

M40 unificata (21 novembre 2026, assorbe M41–M43): dominio pubblico `https://planciacomandi.glaucosilvestri.it/`, CNAME/metadati coerenti e DNS/HTTPS verificati; i workflow richiedono SHA completo e versione espliciti, senza default di release; Windows usa `windows-2025`, macOS conserva `macos-15`. Trigger solo manuali, un job per piattaforma e permessi `contents: read` invariati. `.gitignore` esclude `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12` e `*.pfx`, con eccezione per `.env.example`: i file già tracciati e la cronologia non vengono filtrati. I tag `docs/*` sono storici; nuovi checkpoint `milestone/C<n>`, nuovi tag di versione solo `vX.Y.Z` quando la regola Release lo prevede. `STARTUP_PREFERENCES_HOME.md` è conservato senza modifiche.

### 2. Flusso e responsabilità

Dalla 0.3.20, `windowsAppIdentity.ts` sceglie l’ID di sviluppo o distribuzione per processo e finestra. La configurazione Windows di electron-builder usa lo stesso ID dei pacchetti e conserva il GUID NSIS storico per l’aggiornamento. La sonda di upgrade verifica l’ID e la destinazione dei collegamenti.

Release 0.3.19: `createWindow` assegna identità e ICO al pulsante Windows con `setAppDetails`, prima di mostrarlo. `win.extraResources` copia l’ICO ufficiale in `resources/icon.ico`: Explorer legge un file reale, mentre l’ASAR conserva la copia C33. L’ispettore verifica anche questa risorsa da 0.3.19. `node scripts/smoke-windows-icon.mjs <eseguibile-gemello-fuse-aperti> .` legge AppUserModelID/RelaunchIconResource tramite PowerShell 5.1 e confronta i pixel di entrambe le icone HWND con l’ICO canonico; profili e finestre sono sintetici/nascosti. Il workflow Windows manuale esistente aggiunge solo il passo da 0.3.19 e le evidenze: nessun trigger/job/permesso nuovo. Release 0.3.19 pubblicata e verificata.

M37/0.3.16: configurazione validata → `main` → `SessionManager` (cap sessioni/capacità matcher, soglia e ritenzione backlog, timer) e `children.ts` (timeout). `runtimeLimits` aggiunge il cap al boot esistente per il messaggio UI. `install-native.mjs` verifica le prebuild macOS con `macos-prebuild.mjs`, usando Electron stock separato, architettura e permessi; fallback senza nuove dipendenze. `node scripts/smoke-macos-prebuild.mjs .` prova una copia senza build e un PTY sintetico reale, conservando le evidenze. Nessuna API/flag di prova nel prodotto o nuovo workflow.

C33 (release 0.3.13 pubblicata) unifica nome, icona Windows e lingua iniziale. `initialLocale.ts` consulta la prima lingua preferita dopo ready; `SettingsStore` conserva un valore valido già salvato. `build/icon.ico` entra nell’ASAR e viene selezionato da BrowserWindow su Windows. I lettori dei pacchetti riconoscono i nomi attuali con spazio e quelli storici; il workflow risolve il nome dal checkout sorgenti dopo l’installazione e prova otto avvii sul gemello con fuse aperti. La prova Windows di upgrade 0.3.1 controlla SHA-256 del vecchio installer, stessa voce NSIS, EXE e collegamenti con spazio, rimozione e preferenze sintetiche; è bloccata fuori dai runner GitHub ospitati. Il workflow esegue questo upgrade prima della diagnosi di integrità, che può installare temporaneamente l’EXE e lasciare una registrazione nel runner; il controllo delle installazioni preesistenti resta attivo. La pulizia fuse usa il percorso esatto e preserva i PID preesistenti. Nessun nuovo workflow o canale IPC.

Il ritocco M31 al menu usa un sottomenu Vista esplicito in `editMenu.ts`, con zoom e schermo intero, senza reload, forceReload o toggleDevTools in sviluppo e nei pacchetti. `editMenu.ts` usa sottomenu espliciti anche per appMenu e windowMenu, mantenendo ruoli e scorciatoie native; tutte le etichette sono nei dizionari IT/EN. `settings:update` reinstalla il menu nella lingua scelta, senza ricaricare il renderer. `applicationMenu.test.ts` verifica tutte le etichette IT/EN, ricostruzione del menu, tre piattaforme e scorciatoie Copia/Incolla. Da 0.3.12 lo smoke completo del gemello controlla anche l’assenza di entrambi i comandi di reload; mantiene il controllo storico DevTools per i vecchi pacchetti. Lo smoke verifica Vista/Finestra dopo ogni cambio lingua prima di qualsiasi reload.

M31 (sorgenti 0.3.12) estende il trascinamento alla `.toolbar` solo su macOS, con `no-drag` per gruppo delle viste e sovrapposizioni. `node scripts/smoke-window-chrome.mjs .` verifica otto combinazioni IT/EN, temi e larghezze 860/1280 con la fixture C28 e cinque sessioni sintetiche. Un argomento opzionale indica il renderer o `app.asar`; `--interactive` mantiene aperta la finestra per input nativo. `native-window.json` registra al massimo 1000 posizioni/stati reali della BrowserWindow, senza contenuti. Le asserzioni in `window-chrome-regions.mjs` richiedono `no-drag` per gruppo e pulsanti macOS; sulla barra Windows non trascinabile ammettono `none` o `no-drag`, rifiutando sempre `drag` nei controlli. I casi negativi impediscono di perdere questa distinzione. La sonda salva sotto `RUNNER_TEMP` quando disponibile, così i report sono inclusi negli artifact di errore. Il controllo automatico di CSS, layout e dialoghi non certifica lo spostamento né un dispositivo fisico. I workflow manuali esistenti eseguono la sonda dopo la build; in caso di errore conservano report, coordinate e cattura sintetica per sette giorni.

C29, già M29, assorbe M30. `App` separa la sessione attiva dall’ancoraggio del gruppo: attivare un riquadro visibile conserva posizione e dimensioni, con outline interno di 2 px; `overflow: clip` impedisce al campo nascosto di far scorrere il telaio e il titolo. Affiancate e Incolonnate mantengono la coppia; sessioni nascoste selezionate e Affianca possono scegliere un nuovo gruppo. `TerminalView` apre xterm in `.term-surface`, senza padding; il contenitore esterno conserva il padding e la radice xterm segue l’altezza delle righe. Dopo la build, `node scripts/smoke-terminal-geometry.mjs .` verifica il renderer Electron con la fixture esterna C28, dati e profili sintetici: geometria delle celle, focus e posizioni con cinque sessioni sintetiche, destinazione della tastiera e bordo, rotella e trascinamento reale della barra via CDP, viste/font/lingue/temi, buffer e DPI emulato. Nessun accesso a shell, appunti o dati personali; non sostituisce una prova fisica di mouse/trackpad o Codex CLI. Un terzo argomento opzionale indica un `app.asar` per provare il renderer distribuito. La sonda tiene conto dei controlli alle estremità della barra Windows e verifica anche un tracciato con estremità riservate emulato su macOS; la pressione deve afferrare il cursore senza paginare prima del trascinamento. Registra coordinate e posizioni di scorrimento. I workflow di packaging manuali eseguono la stessa regressione dopo la build; in caso di errore quello Windows conserva report JSON e cattura della sola fixture per sette giorni. Il test fuse macOS individua il framework con `pathToFuseFile`; lo smoke dei pacchetti richiede la chiusura CDP dell’app di prova prima del fallback SIGTERM.

M36/0.3.15: `pasteSafety.ts` decide sul testo già limitato; `pasteConfirmation.ts` gestisce una sola scelta, invalidazione e destinatario. `terminalEdit.ts` centralizza tutti gli incolla e i drop, risponde subito al protocollo Modifica prima di leggere gli appunti e conserva il payload fino alla scelta. `TerminalView` intercetta paste prima di xterm. Il nuovo dialogo non espone il testo e mantiene Annulla/focus. Dopo build, `node scripts/smoke-multiline-paste.mjs .` usa la fixture terminal-stream esterna con appunti sintetici; il terzo argomento facoltativo è il percorso di `app.asar`. Nei workflow manuali esistenti il nuovo passo segue terminal-stream, con soli report/catture sintetiche in caso di guasto. Nessun nuovo trigger, job, permesso o canale del prodotto.

C28 mantiene tutti i terminali montati, nascondendo solo i riquadri non selezionati. `terminalStream.ts` ordina snapshot iniziale e chunk in arrivo; non filtra input o risposte di protocollo. Un terminale viene distrutto alla chiusura della sua sessione. Dopo la build, `node scripts/smoke-terminal-stream.mjs` prova il renderer con un bridge sintetico, senza shell, dati o appunti reali. Lo smoke full del pacchetto aggiunge `smoke-terminal-protocol.mjs`, con una sonda Node locale su PTY isolata. Da 0.3.10 lo smoke dei pattern verifica lingua e tema tramite `settings:updated` e controlla l'identità dei terminali, senza ricaricare il renderer sulle PTY aperte; conserva il percorso con reload per i vecchi pacchetti.

`src/main.tsx` monta `App.tsx`. La UI usa il contratto in `src/env.d.ts`; `electron/preload.ts` espone le operazioni specifiche. `electron/main.ts` registra gli handler e delega a impostazioni, shell e sessioni. `sessions.ts` raccoglie output, titoli, schermo e processi figli e invoca la logica pura di `status.ts`. Il main pubblica gli aggiornamenti alla UI.

M7 invia solo porzioni limitate dello schermo a un singolo worker Node per le regex personalizzate; le regole integrate restano nel main. `customPatterns.ts` coalesca le richieste per sessione, cancella i lavori alla chiusura e sospende un profilo che supera il budget. Il main riceve solo i fatti di matching; la UI riceve i consueti metadati di stato e un codice di avviso localizzato. I quattro limiti `statusPatterns` sono validati da `appConfig.ts`; non servono nuovi file worker nel pacchetto perché il programma statico è incluso in main.js.

Il workflow Windows manuale esegue la suite completa, inclusi i confronti nativi PowerShell 5.1/7, prima di build e packaging.

La landing elenca le shell per piattaforma, compresa fish, con testi IT/EN in `i18n.js` e layout responsivo in `site.css`.

La landing è indipendente dalla UI Electron: `preferences.js` applica lingua e tema prima del primo rendering; gli script classici differiti caricano `i18n.js` prima di `site.js` per testi, attributi e galleria, anche nell'apertura diretta dell'HTML. Le due chiavi di localStorage appartengono al sito e non a `settings.json`. Il controllo strutturale verifica anche sintassi e riferimenti agli elementi della UI.

La landing propone per ogni piattaforma i pacchetti dell’ultima release stabile disponibile con entrambi i pacchetti previsti e il relativo file dei checksum. Se l’ultima release è solo per macOS, i collegamenti Windows continuano a puntare alla release Windows precedente. Quando mancano i metadati o JavaScript è disabilitato, i collegamenti interessati aprono l’[elenco delle release](https://github.com/gloutchov/Plancia-Comandi/releases). Il sito legge solo metadati pubblici GitHub, senza account, credenziali o contenuti dei terminali. L’anteprima usa `vite.site.config.ts`, separata dalla configurazione Electron.

La UI non importa `node-pty` né accede direttamente al filesystem. I dizionari condivisi mantengono le chiavi inglesi allineate a quelle italiane tramite TypeScript. La schermata di avvio usa il dizionario italiano finché le preferenze non sono caricate; la lingua iniziale è rilevata da C33, componente M35. P2 è completata tramite C33/C37. `src/shared/csp.ts` descrive la policy del renderer; Vite la inietta nell'HTML e il main la ripete sugli header delle risposte dell'app. `src/shared/legacyIpc.ts` decide se un messaggio precedente a M1 può raggiungere sessioni, impostazioni, dialoghi o la shell. La mappa delle responsabilità non implica che tutti i confini di sicurezza siano completi: vedere [SECURITY_MODEL.md](SECURITY_MODEL.md).

M8 separa `SettingsStore` (normalizzazione), `SettingsFile` (lettura/recupero/migrazione), `privateFile` (scrittura e backup) e `diagnostics` (metadati). I due nuovi limiti sono in `settings.maxBytes` e `diagnostics.maxBytes`. L’evento main→UI `settings:warning` non espone percorsi o contenuti e non aggiunge comandi privilegiati. I test interrompono worker reali durante scrittura/rename; lo smoke da 0.3.6 usa un guasto reale del profilo sintetico nei due temi e lingue.

Lo smoke `full` imposta HOME, appData, userData e sessionData prima del main mediante debugger su loopback; non usa profili personali, credenziali o appunti reali. Lo smoke `release` non apre quel debugger: il gemello con i fuse aperti conserva il percorso `full`, e il binario di release usa il CDP del renderer solo su `127.0.0.1`. Da 0.3.7 aggiunge i negativi IPC/CSP e i permessi. Per provare entrambi i formati macOS, dopo build e packaging: `node scripts/smoke-macos-formats.mjs release . 0.3.10`. Estrae lo ZIP, monta il DMG in sola lettura, ispeziona e avvia entrambi fuori dal checkout, poi smonta il volume. I temporanei restano per il controllo. Il workflow Windows esistente esegue lo stesso smoke su scompattato, portable e installato; quello macOS manuale include ora DMG e ZIP, senza avvio remoto quando i controlli locali sono equivalenti.

Nei sorgenti M32/0.3.14, `sessions.ts` delega le interrogazioni a `childPolling.ts`: una richiesta globale per sessioni vive, nessuna senza sessioni, scadenza normale e backoff 10/20/40/60 s. `children.ts` inoltra AbortSignal al solo comando di snapshot e rifiuta risposte Windows vuote/malformate. Il contratto SessionInfo aggiunge il solo booleano `processDetectionUnavailable`; il renderer mostra l’avviso localizzato senza sospendere input o altri segnali. I budget sono in `config/app.config.json` (`childPolling`), validati da `appConfig.ts`. M37/0.3.16 aggiunge `sessions` e `processSnapshot` al file centrale, collegandoli a manager e adapter; P2 è completata tramite C33/C37; ulteriori parametri richiedono una nuova decisione. Nei workflow manuali esistenti, lo smoke del renderer terminal-stream segue la build; non è stato avviato un workflow da questa preparazione locale.

### 3. Comandi e verifiche

**Release 0.3.20 pubblicata, 26 novembre 2026.** Il commit applicativo `c2537da020a67408e620a32944d0487e2a1c3267` è la base dei quattro pacchetti. La CI Windows ha verificato GUID, collegamenti, upgrade e avvio dei pacchetti. Lo smoke macOS ha aperto DMG e ZIP. Il controllo locale di Explorer ha coperto la versione installata e la portabile scaricata. [Release e SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.20) · [Windows x64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787767504) · [macOS ARM64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787772253)

**Release 0.3.19 pubblicata, 25 novembre 2026.** Aggiunge identità e risorsa ICO esplicite al pulsante nella barra delle applicazioni Windows. [Release e SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.19) sul commit `6b77a70d018eeaa59ad64ffc63f913baea5e4b37`; [Windows 45595863728](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45595863728) e [macOS ARM64 45597077290](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45597077290) riuscite. Windows: 613 test/5 saltati, PowerShell 5.1/7, sonda nativa dell’icona, installer/portatile e aggiornamento verificati. macOS: build e smoke dei DMG/ZIP reali. Portatile provato anche su Windows locale. Quattro pacchetti e due manifest riscaricati, SHA-256 e sei URL pubblici verificati; ZIP/TAR sorgenti confrontati con 224 file Git. Nessuna firma di distribuzione o notarizzazione; Linux, macOS Intel e icone di collegamenti personali già fissati non verificati. Dettagli nel [piano](PLAN.md).

**Release 0.3.18 pubblicata, 23 novembre 2026.** Fit 0.11, web-links 0.12 e React/ReactDOM 19.3.1 sono inclusi nella [release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.18) sul commit `16d87d7c0c9944424870f572dcdc3907232483c3`, con Electron 45.4.1. Le run [Windows 45228957575](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228957575) e [macOS ARM64 45228965581](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228965581) sono riuscite; le note registrano smoke dei pacchetti, geometria del terminale e checksum verificati. Sono allegati installer/portable Windows x64, DMG/ZIP macOS ARM64 e due manifest SHA-256. Le prove sono sui runner GitHub: nessuna firma di distribuzione o notarizzazione, nessun pacchetto Linux o macOS Intel e nessuna nuova prova visiva su macchine personali. La successiva [PR #26](https://github.com/gloutchov/Plancia-Comandi/pull/26), integrata il 24 novembre, aggiorna solo la toolchain a Vitest 5.1.1; versione e pacchetti della release restano invariati. Dettagli nel [piano](PLAN.md).

**Revisione Dependabot, 24 novembre 2026.** Vitest è fissato a 5.1.1; Vite 6.4.6 e `@types/node` 22.19.1 restano invariati. Suite Windows completa (compresi PowerShell 5.1/7), build, `check:site` e audit eseguiti nella copia locale ignorata `out/dependabot-review-20261124/`, preservando le dipendenze del checkout principale. La prova isolata di installazione della PR Vite #21, senza script e in modalità dry-run, restituisce `ERESOLVE` per il peer di `@vitejs/plugin-react` 5.1.4. PR #26 integrata in main al commit `e4384c220ecbe45f39866883926f7d379f4d91c5`; #22 chiusa come assorbita, #21/#23 chiuse senza merge. Pages `45385967754` riuscita, branch obsoleti rimossi; nessuna nuova release. Esiti e limiti in [PLAN.md](PLAN.md#437-revisione-pr-dependabot--24-novembre-2026).

**C33 pubblicata, 20 novembre 2026 — release 0.3.13 (M34/M35 assorbite).** Nome installato **Plancia Comandi**, ICO ufficiale Windows e lingua iniziale dal sistema, con override e preferenze conservati. Commit `6bab754c79ced9e530e73e30f8bca59fd55c4ffc`, tag annotati `milestone/C33` e `v0.3.13`, [release 0.3.13](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13), ID `453136648`, pubblicata alle 21:17:23 (Europe/Rome). [Windows 44792620689](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44792620689): 513 test/4 saltati, PowerShell 5.1/7 e upgrade/rimozione 0.3.1 verificati. macOS ARM64: 514 test/3 saltati, otto primi avvii, upgrade e smoke finali dei pacchetti riusciti. Quattro binari senza certificato di firma e due manifest SHA-256 riscaricati e confrontati; sei URL pubblici HTTP 200, archivi sorgente identici ai 199 file Git. Branch M33 rimosso. Prova visiva nativa Windows rimandata su autorizzazione esplicita e dichiarata nelle note; Linux, macOS Intel e Gatekeeper su download in quarantena non verificati. Dettagli nel [piano](PLAN.md).

**C31 pubblicata, 20 novembre 2026 — release 0.3.12.** Barra superiore macOS trascinabile; Reload, Force Reload e DevTools rimossi dal menu; menu IT/EN aggiornati subito con le preferenze. Commit `eb038ff2fed3e02c195a6e88e83f03dc9c9f48a0`, tag annotati `milestone/C31` e `v0.3.12`, [release 0.3.12](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.12), ID `452884831`, pubblicata alle 16:56:54 (Europe/Rome). Windows [44763826255](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44763826255): 491 test/4 saltati, PowerShell 5.1/7, 194 scenari terminali e otto chrome; scompattato, portable e installato verificati. macOS: 492 test/3 saltati, otto scenari ASAR, smoke completi, fuse, errori di avvio, ZIP/DMG fuori dal checkout e SHA-256. Quattro binari non firmati e due manifest scaricati e confrontati con i locali; dopo pubblicazione ID, dimensioni e digest invariati, sei URL pubblici HTTP 200. ZIP/TAR sorgenti coincidono con i 191 file Git. Branch M31 rimosso localmente e sul remoto. Ripristini nativi macOS e monitor esterni non verificati separatamente; Windows provato sul runner, macOS Intel/Linux e Gatekeeper su download in quarantena non verificati. Dettagli nel [piano](PLAN.md).

**C29 pubblicata, 20 novembre 2026 — release 0.3.11, M30 assorbita.** Scorrimento e area utile del terminale corretti; selezionare un riquadro visibile conserva posizione, dimensioni e titolo, con bordo attivo interno di 2 px. Commit `023b93414489bd2facdb124d56617ee0faf0600a`, [Windows 44728165795](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44728165795) riuscita: 474 test/4 POSIX saltati, PowerShell 5.1/7, 194 controlli del renderer, fuse e smoke di scompattato/portable/app installata. macOS ARM64: suite locale 475/3 saltati, 194 controlli sui sorgenti e 194 sull’ASAR, build e smoke nativi dei DMG/ZIP finali. Tag annotati `milestone/C29` e `v0.3.11`, main remoto e [release 0.3.11](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.11) verificati. Quattro pacchetti senza firma con certificato e due manifest SHA-256 riscaricati e confrontati con i digest; sei link pubblici HTTP 200. ZIP/TAR sorgenti corrispondono ai 187 file Git del tag. Branch M29 rimosso localmente e sul remoto. Windows verificato sul runner; prove fisiche mouse/trackpad, Codex CLI reale, Linux, macOS Intel e Gatekeeper su download in quarantena non documentati separatamente. Dettagli e limiti nel [piano](PLAN.md).

**C28 pubblicata, 19 novembre 2026 — release 0.3.10.** Cambio sessione e vista conservano lo stesso terminale, con snapshot e output concorrente ordinati. Commit `593394a79aadd0e5e33a9acc25962a99f421fc72`, [Windows 44544442665](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544442665) e [macOS ARM64 44544449320](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544449320) verificati. Windows: 474 test riusciti/4 POSIX saltati, PowerShell 5.1/7 e scompattato/portable/app installata; macOS: build e smoke nativi di scompattato/DMG/ZIP. Portable finale provato anche su Windows locale con profilo sintetico. Quattro pacchetti non firmati e due manifest SHA-256 nella [release pubblicata](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.10), riscaricati e confrontati con i digest verificati. Verifiche e limiti nel [piano](PLAN.md).

Da 0.3.9 `smoke-package.mjs` prova automaticamente le dieci variabili di sviluppo impostate, anche sul binario con fuse chiusi; `--development-flags` forza la prova nel solo harness. Sul gemello lo smoke prova anche il blocco effettivo di `openDevTools` e l’assenza della voce menu. `node scripts/smoke-startup-failure.mjs <eseguibile-gemello> 0.3.9` inietta guasti sintetici solo tramite debugger: controlla dialoghi IT/EN, fallback italiano, stderr senza testo grezzo e uscita 1. La chiamata nativa del dialogo è intercettata, non è una verifica visiva. I workflow manuali esistenti eseguono queste prove senza nuove attivazioni automatiche. Lo smoke Windows fotografa PID e tempo di creazione delle istanze già presenti prima del lancio: le preserva ed esclude solo quelle identità dal conteggio dei nuovi processi; PID riutilizzati restano rilevati.

| Comando | Responsabilità |
| --- | --- |
| `npm ci` | Installazione dal lockfile. Su Windows non ricompila `node-pty`; su macOS e Linux il postinstall lo ricompila per Electron. Il binario di Electron viene scaricato dal suo postinstall. |
| `npm run dev` | Server su loopback `47231` e avvio Electron. |
| `npm test` / `npm run test:watch` | Test Vitest una volta / in osservazione. |
| `npm run build` | `tsc --noEmit` e bundle Vite. |
| `npm run preview` | Anteprima web del renderer; nessun accesso PTY standalone. |
| `npm run check:site` | Verifica landing, CNAME/canonical/Open Graph/hreflang, risorse relative, icone, CSP, URL di release e dizionari IT/EN. |
| `npm run preview:site` | Serve `docs/` su loopback 4174, sotto `/Plancia-Comandi/`, senza avviare Electron. |
| `npm run rebuild` | Ricompilazione delle dipendenze applicative per Electron. |
| `npm run dist` | Bundle e pacchetto per il sistema corrente. |
| `npm run dist:mac` / `dist:win` / `dist:linux` | Bundle e pacchetto della piattaforma indicata. |

Non esistono script npm lint, typecheck separato o e2e. `scripts/package-macos.mjs` descrive DMG e ZIP ARM64 non firmati. `scripts/package-windows.mjs` passa a electron-builder le opzioni Windows senza una shell. `scripts/inspect-package.mjs` confronta i bundle distribuiti con il checkout compilato; `scripts/smoke-package.mjs` verifica il pacchetto sul sistema nativo con dati temporanei e Node.js 24. I test presenti non avviano l'app pacchettizzata e non verificano shell o un canale IPC reale. `electron-fuses.test.ts` copia il binario Electron installato, ne cambia solo il fuse wire e non lo esegue. Coprono la logica pura di stati, viste, quotatura, trascinamento, navigazione, configurazione centrale, file immagine, stringhe CSP, il cancello degli IPC precedenti a M1, la scelta di saltare la ricompilazione su Windows, le opzioni di packaging Windows e quelle macOS ARM64.

La suite M7 avvia worker Node reali con dati sintetici e verifica scadenze, errori, cancellazione e code limitate. `smoke-custom-patterns.mjs`, chiamato dallo smoke nativo per versioni da 0.3.5, verifica app/bridge reattivi durante il caso patologico, fallback, avvisi IT/EN nei due temi e recupero. Le revisioni precedenti non ricevono la fixture patologica perché prive della protezione.

### 4. File locali e generati

```text
node_modules/                     Dipendenze installate; non modificare a mano
dist/                             Renderer generato; ignorato da Git
dist-electron/                    Main e preload generati; ignorati da Git
release/                          Pacchetti generati; ignorati da Git
.vite/, out/, *.log, *.local       Cache/output/stato locale ignorati da Git
.git/                             Metadati Git; usare i comandi Git
<Electron userData>/settings.json  Preferenze fuori dal checkout, potenzialmente con percorsi privati
<Electron userData>/settings.json.bak, *.bak  Copie di recupero private, mai sovrascritte
<Electron userData>/settings.json.tmp-*      Temporanei ignorati al riavvio, possibili dopo un’interruzione
<Electron userData>/diagnostics.jsonl[.1]    Due log locali limitati con soli metadati
```

`build/` e `docs/screenshots/` contengono asset sorgente tracciati: non confonderli con output eliminabile. `package-lock.json` è generato da npm ma è tracciato; cambiarlo solo per una modifica alle dipendenze autorizzata. Le modifiche preesistenti ai due file package restano escluse dal commit documentale. Nessuna esclusione Git sostituisce un controllo dei segreti.

## English

This map describes Plancia Comandi **0.6.2** source structure, module responsibilities and generated files. Update it when sources, commands, tests, workflows or documentation change.

**Contents**

- [1. ASCII structure](#1-ascii-structure)
- [2. Flow and responsibilities](#2-flow-and-responsibilities)
- [3. Commands and checks](#3-commands-and-checks)
- [4. Local and generated files](#4-local-and-generated-files)

### 1. ASCII structure

```text
Plancia-Comandi/
|-- README.md                         IT/EN introduction and startup
|-- ISTRUZIONI.md                     Italian manual
|-- INSTRUCTIONS.md                  Complete English translation
|-- QUICK-START_Desktop.md            IT/EN desktop quick start
|-- SECURITY_MODEL.md                IT/EN security controls and limitations
|-- PLAN.md                          IT/EN plan and checks
|-- MAP.md                           This IT/EN map
|-- AGENTS.md                        Operating rules for maintainers and agents
|-- STARTUP_PREFERENCES_HOME.md      Designer's HOME preferences, with the cloud-agent appendix; not repository documentation
|-- LICENSE                          Apache License 2.0
|-- package.json                     Canonical version, dependencies and npm scripts
|-- package-lock.json                Reproducible dependency resolution
|-- .gitignore                       Output, dependency, log, environment and private-key exclusions
|-- electron-builder.json5           Package targets and contents
|-- vite.config.ts                   Local server, development CSP and main/preload/renderer bundles
|-- vite.site.config.ts              Static landing preview, isolated from Electron plugins and CSP
|-- vitest.config.ts                 Unit tests in a Node environment
|-- tsconfig.json                    Application TypeScript checking
|-- tsconfig.node.json               TypeScript configuration for Vite
|-- index.html                       Renderer HTML document; the Vite plugin injects the CSP
|-- config/
|   `-- app.config.json              Clipboard, drag-and-drop, input and pattern limits
|-- native/win-launch/plancia-win-launch.c  WRITE_RESTRICTED token and a job without breakaway; the session writes in the chosen folder, and the smoke exe is not packaged
|-- electron/
|   |-- main.ts                      Window, lifecycle, IPC, CSP, notifications, demo
|   |-- caffeine.ts                  Automatic sleep blocker tied to running sessions
|   |-- permissions.ts              Denies Chromium permission checks and requests
|   |-- legacyIpc.ts                 Registration of the IPC channels that predate M1
|   |-- preload.ts                   Dedicated renderer API bridge
|   |-- editMenu.ts                  Application menu, editing and View without reload/DevTools
|   |-- clipboardIpc.ts              Clipboard reads and writes
|   |-- customPatterns.ts            Single worker, bounded queue, timeout and M7 fallback
|   |-- customPatternWorker.ts       Static worker program bundled into main
|   |-- sessions.ts                  PTY creation/closing; on Windows useConptyDll and taskkill /T /F before pty.kill
|   |-- projectIsolation.ts          M44 launch through Seatbelt or Docker and resource release
|   |-- projectIsolationCommands.ts  Native command limits and Seatbelt arguments
|   |-- projectWorkspaces.ts         Git copy and management of persistent APFS volumes
|   |-- projectDocker.ts             Local offline container and gRPC FUSE check
|   |-- windowsIsolationProbe.ts     Windows CurrentBuild and UBR read used to offer project-write; no MXC, WSL or Docker probe
|   |-- settings.ts                  Preferences, defaults, validation and migration
|   |-- initialLocale.ts             Primary system language, EN fallback and saved override
|   |-- settingsFile.ts              Bounded reads, .bak recovery, write protection and migration
|   |-- privateFile.ts               Regular files, exclusive temporary files, fsync and rename
|   |-- diagnostics.ts               Bounded local logs with allowlisted metadata only
|   |-- startupFailure.ts            IT/EN error, allowlisted diagnostics and deferred exit 1
|   |-- windowsAppIdentity.ts        Separate Windows identities for development and packages
|   |-- shells.ts                    Platform shell detection
|   |-- children.ts                  Cancellable snapshots, timeouts and terminating PowerShell errors
|   |-- childPolling.ts              Shared polling, deadlines, backoff and cancellation
|   `-- screen.ts                    Headless terminal screen parser
|-- src/
|   |-- main.tsx                     React entry point and style imports
|   |-- App.tsx                      Workspace, session and dialog coordination
|   |-- env.d.ts                     window.plancia bridge types
|   |-- styles.css                   Layout, themes and components
|   |-- termTheme.ts                 Terminal palettes
|   |-- shortcuts.ts                 Shortcut recognition
|   |-- shortcuts.test.ts            Copy, paste and Ctrl+C tests
|   |-- useSessionStatus.ts          Session snapshots, clock and observations
|   |-- terminalStream.ts            M28 snapshot/output ordering and sequence deduplication
|   |-- terminalStream.test.ts       Parsing race, fragmented queries, input and disposal
|   |-- terminalEdit.ts              Copy, paste/drop, bounds and common multiline guard
|   |-- pasteConfirmation.ts         One decision, destination and invalidation of late reads
|   |-- pasteConfirmation.test.ts    Cancellation, overlapping requests and revision
|   |-- terminalPaste.test.ts        Confirm/cancel, limits, Edit protocol and lifecycle
|   |-- terminalEdit.test.ts         Paste dedup, acc/key sequence, orphan gesture and FIFO cap tests
|   |-- terminalEdit.powershell.test.ts Unicode drop and pasted-image path tests
|   |-- terminalEdit.fish.test.ts     Fish drop, image, limit and free-text tests
|   |-- test/
|   |   |-- fishQuoting.ts           Synthetic paths and expected fish escapes
|   |   |-- powershellQuoting.ts     Synthetic cases and clipboard bridge stub for PowerShell tests
|   |   |-- powershellNativeTransport.ts UTF-8/base64 protocol and native report validation
|   |   `-- powershellNativeTransport.test.ts Unicode, delimiter and invalid report tests
|   |-- cx.ts                        CSS class-name helper
|   |-- scrollbarFit.ts             Real scrollbar width for Fit 0.11, without a ruler
|   |-- scrollbarFit.test.ts        Width calculation and absence of the ruler
|   |-- components/
|   |   |-- Sidebar.tsx              Session list and rename coordination
|   |   |-- SessionRow.tsx           Compact card and per-session disclosure
|   |   |-- SessionStatus.tsx        Badge, last valid time and estimate detail
|   |   |-- TerminalView.tsx         xterm, resize, scrollbar, clipboard and links
|   |   |-- TerminalMenu.tsx         Copy and Paste context menu
|   |   |-- PasteConfirmationDialog.tsx IT/EN confirmation, focus trap and initial Cancel
|   |   |-- LayoutSwitcher.tsx       Icons for the four views
|   |   |-- NewSessionDialog.tsx     Name, shell and folder selection
|   |   |-- SettingsDialog.tsx       Preferences and detection parameters
|   |   `-- ConfirmDialog.tsx        Session-closing confirmation
|   `-- shared/
|       |-- types.ts                 Shared data contracts
|       |-- i18n.ts                  IT/EN dictionaries and shortcut labels
|       |-- paths.ts                 Visual path shortening
|       |-- appConfig.ts             Central-configuration validation
|       |-- ptyProbe.ts              pty.node paths, including the prebuild
|       |-- startupTrace.ts          Development-only opt-in trace
|       |-- developmentOptions.ts    Ten variables ignored in packages
|       |-- developmentOptions.test.ts Development/package matrix and aliases
|       |-- startupFailure.test.ts   Locales, privacy and exit after effect failures
|       |-- appConfig.test.ts        Configuration, default and childPolling budget tests
|       |-- caffeine.test.ts         Single blocker, release and shutdown
|       |-- childPolling.test.ts     Fake timers: no sessions, intervals, backoff and cancellation
|       |-- children.test.ts         Mock commands, errors, parsing and AbortSignal
|       |-- sessionChildPolling.test.ts  Fake PTYs, warning, recovery and lifecycle
|       |-- shellQuote.ts            Shell path quoting
|       |-- shellQuote.test.ts       POSIX, fish, PowerShell and cmd tests
|       |-- shellDetection.test.ts   Mocked detection of the four fish paths, without real shells
|       |-- shellQuote.native.test.ts Native API comparison and PowerShell 5.1/7 round-trip without module autoload, UTF-8/base64 files and stage diagnostics, platform conditional
|       |-- pasteSafety.ts           Pure decision: LF/CR and effective bracketed paste
|       |-- pasteSafety.test.ts      One line, trailing newline, LF/CR and bracketed mode
|       |-- drop.ts                  Choice between dropped paths and text
|       |-- drop.test.ts             Drag-and-drop tests
|       |-- layout.ts                View availability and visible sessions
|       |-- layout.test.ts           View tests
|       |-- navigation.ts            Navigation-blocking decision
|       |-- navigation.test.ts       Allowed-navigation tests
|       |-- csp.ts                   Production and development CSP
|       |-- csp.test.ts              Policy tests, with no eval and no remote hosts
|       |-- ipcSender.ts             WebContents, mainFrame and expected document
|       |-- legacyIpc.ts             Sender and payload checks for IPC that predates M1
|       |-- ipcSender.test.ts        Missing/disposed/foreign frames and URL spoofing
|       |-- ipcRegistration.test.ts  All 16 handlers with synthetic effects
|       |-- permissions.test.ts      Both handlers, including unknown types
|       |-- legacyIpc.test.ts        Isolated negative tests for a foreign sender and an invalid payload
|       |-- settingsForm.ts          Dialog numbers and a settings update
|       |-- settingsForm.test.ts     Tests for 1e400 and a null update
|       |-- settingsStore.test.ts    Temporary files, corruption, bounds, failures and real interruption
|       |-- initialLocale.test.ts    System languages, fallbacks and isolated saved preferences
|       |-- diagnostics.test.ts      Redaction, rotation, PTY/IPC failures and localized messages
|       |-- diagnosticMessages.ts    Warning/error codes without native text in UI
|       |-- textLimit.ts             Text cut that does not split an emoji
|       |-- textLimit.test.ts        Test of an emoji straddling the limit
|       |-- applicationMenu.test.ts IT/EN menu tests, three platforms and source/package modes
|       |-- nativeInstall.test.ts    Test of the Windows prebuild or rebuild choice
|       |-- sessionLimits.test.ts    Limits/timeouts, clamp, backlog and IT/EN message
|       |-- clipboardImages.ts       Image save and cleanup
|       |-- clipboardImages.test.ts  Path, permission and cleanup tests
|       |-- customPatternText.ts     Bounded copy and worker screen-row selection
|       |-- customPatternText.test.ts Bounds and 10/12-row context tests
|       |-- customPatterns.test.ts    Real workers: pathological regexes, queue, cancellation and recovery
|       |-- status.ts                Pure status and notification logic
|       |-- sessionFreshness.ts      Age, revisions and last valid evaluation
|       |-- sessionFreshness.test.ts Ordering, clock, expiry and recovery tests
|       `-- status.test.ts           Pure-logic tests
|-- .github/
|   |-- dependabot.yml              Monthly npm and GitHub Actions updates; not a workflow
|   `-- workflows/
|       |-- package-macos.yml         Manual macOS packaging, run for v0.3.0
|       `-- package-windows.yml      Manual Windows packaging, run for v0.3.0
|-- scripts/
|   |-- demo-codex.sh                 Bash busy/attention/idle simulation
|   |-- check-site.mjs                Landing, CNAME/metadata, dictionary, resource, CSP and link checks
|   |-- site-releases.test.ts        Latest metadata validation, errors, bounds and fallback tests
|   |-- site-preferences.test.ts      Language, theme, blocked storage and invalid-value tests
|   |-- inspect-package.mjs          ASAR bundle, distributed contents and conpty.dll plus OpenConsole.exe hashes
|   |-- install-native.d.mts        Types for the script, used by the tests
|   |-- install-native.mjs          Postinstall: Windows prebuild, macOS probe or rebuild
|   |-- macos-prebuild.mjs          Architecture, Electron loading and helper permission
|   |-- macos-prebuild.d.mts        Compatibility-probe contract
|   |-- macos-prebuild.test.ts      Negative ABI/architecture/file/permission/env cases
|   |-- smoke-macos-prebuild.mjs    Clean synthetic installation without compiler and real PTY
|   |-- probe-m44-git.mjs          macOS Git and hard-link probe; --apfs checks persistence across remount
|   |-- mac-unpacked-paths.mjs       Finds the single .app and reads CFBundleExecutable
|   |-- package-macos-cli.mjs        Starts electron-builder for macOS
|   |-- package-macos.mjs            Unsigned macOS arm64 DMG and ZIP options
|   |-- packaged-app-names.mjs       Spaced names and historical-reader compatibility
|   |-- packaged-app-names.test.ts   Actual builder names, ICO and fuse-binary selection
|   |-- configured-windows-exe.mjs   EXE name from source checkout for the Windows workflow
|   |-- smoke-windows-name-upgrade.ps1  Hosted runner only: 0.3.1 upgrade, names, shortcuts, removal and preferences
|   |-- package-macos.test.ts        Options and app-path tests
|   |-- package-windows.mjs          Windows electron-builder options, no shell
|   |-- package-windows.test.ts      Tests of the booleans and artifact names
|   |-- packaging-globs.test.ts      Public minimatch APIs of both packaging consumers
|   |-- packaging-semver.test.ts     Semver APIs and version resolved by app-builder-lib
|   |-- smoke-custom-patterns.mjs    M7 package smoke: timeout, warnings, bridge and recovery
|   |-- fixtures/                    Static main/preload for the M28 renderer smoke
|   |-- smoke-terminal-geometry.mjs  M29: geometry, wheel, thumb, views/fonts and synthetic buffers
|   |-- smoke-window-chrome.mjs     M31: drag/no-drag regions and controls; interactive native check
|   |-- smoke-initial-locale.mjs    M33: eight real twin launches, languages/themes and overrides
|   |-- smoke-windows-icon.mjs       Native Windows identity and icons on the twin, no installation
|   |-- windows-icon-probe.ps1       Shell property reads and HWND icon pixel comparisons
|   |-- windows-icon-probe.test.ts   External PowerShell module isolation with a synthetic module
|   |-- window-chrome-regions.mjs    Separate macOS/Windows CSS assertions, no native input
|   |-- window-chrome-regions.test.ts Windows regression and negative control-region cases
|   |-- smoke-terminal-stream.mjs    Synthetic renderer: DA/OSC, views, warnings and freshness in IT/EN
|   |-- smoke-session-disclosure.mjs  Card, keyboard, accessibility and layout renderer checks
|   |-- smoke-multiline-paste.mjs     M36: synthetic clipboard, confirmation, focus and renderer/ASAR
|   |-- smoke-terminal-protocol.mjs  Native PTY DA/OSC queries in full smoke from 0.3.10
|   |-- smoke-driver.mjs             Inherited environment, isolated profile and loopback debugger
|   |-- smoke-development-flags.mjs  Ten-variable probes with no product bypass
|   |-- smoke-development-flags.test.ts Version threshold and forbidden output detection
|   |-- smoke-startup-failure.mjs    Synthetic failures: IT/EN, 10 early Windows cases, stderr and exit 1
|   |-- smoke-worker.mjs             Non-debug worker defaults and ConPTY handshake fixture
|   |-- smoke-worker.test.ts         Attached-inspector regression and explicit worker options
|   |-- smoke-report.mjs             Bounded allowlisted failure metadata
|   |-- smoke-report.test.ts         Content redaction and 32-request bound
|   |-- smoke-driver.test.ts         Isolated environment and debugger discovery without stderr
|   |-- smoke-security.mjs           Live IPC, permissions and CSP in packages
|   |-- smoke-macos-formats.mjs      ZIP in a tilde path, read-only DMG, inspection and smoke
|   |-- smoke-settings.mjs           M8 smoke: save failure, IT/EN warnings and recovery
|   |-- electron-fuses.mjs           Nine fuse values, open twin and SHA-256 chain
|   |-- electron-fuses.test.ts       Flip on an Electron copy and manifest binding
|   |-- after-pack-fuses.mjs         Copies the twin and flips fuses in the package
|   |-- smoke-fuses.mjs              Fuse read and negative tests on the release binary
|   |-- fuse-smoke-cases.mjs         ELECTRON_RUN_AS_NODE outcome and exit detail
|   |-- check-fuse-wires.mjs         Prints and checks the release and twin fuses
|   |-- diagnose-fuse-variants.mjs   Clean launch with one fuse on, and the INTEGRITY read
|   |-- asar-integrity-resource.mjs  Windows INTEGRITY resource and ASAR header hash
|   |-- fuse-smoke-launch.mjs        Same profile as smoke-package, tree stop and log tail
|   |-- fuse-smoke-launch.test.ts   Cleanup scoped to the probe binary, existing instances preserved
|   |-- check-mac-bundles.mjs        Ad-hoc signature and default twin fuses, before smoke
|   |-- prepare-open-fuse-twin.mjs   Twin taken from the finished binary, fuses reset to defaults
|   |-- assert-release-fuses.mjs     Fuses on the exe: direct when it has the sentinel, otherwise the exe extracted from portable
|   |-- windows-package-exe.mjs      Extracts current or legacy EXE from the portable 7z wrapper
|   |-- conpty-orphans.mjs           ConPTY close with a child and the orphan check
|   |-- conpty-orphans.test.ts       Process table and unhandled rejection
|   |-- verify-sha256-manifest.mjs   The manifest names the files just hashed
|   `-- smoke-package.mjs            Isolated native package smoke, full or release
|-- build/
|   |-- icon.png                     Linux and window icon, 1024 PNG
|   |-- icon.ico                     Windows icon, 16, 24, 32, 48, 64, 128 and 256
|   `-- icon.icns                    macOS icon, 824 content on a 1024 canvas
|-- public/
|   `-- icon.png                     Identical copy of build/icon.png, used by the sidebar
`-- docs/
    |-- index.html                   IT/EN static landing, Pages entry point
    |-- site.css                     Responsive layout, themes and accessible controls
    |-- preferences.js               Language and theme before first paint
    |-- i18n.js                      IT/EN landing dictionaries
    |-- releases.js                  Bounded GitHub metadata and validated downloads by platform
    |-- site.js                      Gallery, translations, manual links and controls
    |-- .nojekyll                    Static publication without Jekyll transformation
    |-- assets/
    |   |-- icon.png                 Identical copy of the build/ PNG icon
    |   `-- icon.ico                 Identical copy of the build/ ICO favicon
    `-- screenshots/
        |-- plancia-dark.png         Dark-view example
        |-- plancia-light.png        Light-view example
        |-- plancia-settings.png     Italian settings
        |-- plancia-dark-en.png      English dark view
        |-- plancia-light-en.png     English light view
        |-- plancia-settings-en.png  English settings
        |-- plancia-caffeine-light.png     Caffeine in Italian, light mode
        |-- plancia-caffeine-dark.png      Caffeine in Italian, dark mode
        |-- plancia-caffeine-light-en.png  Caffeine in English, light mode
        |-- plancia-caffeine-dark-en.png   Caffeine in English, dark mode
        `-- capture.json            Capture version, environment, isolation and SHA-256
```

`.github/dependabot.yml` configures monthly version updates for npm at the root and for the GitHub Actions in `package-macos.yml` and `package-windows.yml`. It is not a workflow, does not change triggers or permissions and does not change dependencies. `.github/workflows/package-windows.yml` has one manually triggered Windows job, with no push/PR trigger or automatic publication. It is set up to build distinctly named installer and portable packages, runner checks and checksums. Run `43226304320` produced the Windows packages of release v0.3.0 and also checked the portable executable and the installed app. The packaging step calls `scripts/package-windows.mjs` from the workflow checkout, so PowerShell does not receive `-c.*` or `--config.*`. `.github/workflows/package-macos.yml` is manual only, on the `macos-15` runner, and built the unsigned ARM64 DMG and ZIP of release [v0.3.0](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.0) in run `43257940568`; smoke tests and inspection covered only the unpacked app. The macOS ARM64 packages of release `v0.2.0` were built and tested locally. The C4 landing is in `docs/`, with `main:/docs` as the publishing source. No repository workflow is added: GitHub’s managed Pages deployment will be necessary after approvals. `.nojekyll` preserves static files; assets use relative paths. `config/app.config.json` is the central configuration for clipboard, drag-and-drop and input limits; interface preferences remain in `settings.json`, outside the checkout. Some other limits remain module constants, as recorded in the security model. P2 is completed through C33/C37 by designer decision; further centralization requires a new decision.

Unified M40 (21 November 2026, absorbs M41–M43): public domain `https://planciacomandi.glaucosilvestri.it/`, consistent CNAME/metadata and verified DNS/HTTPS; workflows require an explicit full SHA and version, with no release default; Windows uses `windows-2025`, macOS keeps `macos-15`. Manual-only triggers, one job per platform and `contents: read` permissions stay unchanged. `.gitignore` excludes `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12` and `*.pfx`, except `.env.example`: already tracked files and history are not filtered. The `docs/*` tags are historical; new checkpoints use `milestone/C<n>`, with new version tags only `vX.Y.Z` when required by the Release rule. `STARTUP_PREFERENCES_HOME.md` is preserved unchanged.

### 2. Flow and responsibilities

Starting in 0.3.20, `windowsAppIdentity.ts` selects the development or distribution ID for the process and window. The electron-builder Windows configuration uses the same ID as the packages and retains the historical NSIS GUID for upgrades. The upgrade probe checks shortcut identities and targets.

Release 0.3.19: `createWindow` assigns the Windows button identity and ICO with `setAppDetails` before showing it. `win.extraResources` copies the official ICO to `resources/icon.ico`: Explorer reads a real file while ASAR retains the C33 copy. The inspector checks this resource from 0.3.19. `node scripts/smoke-windows-icon.mjs <open-fuse-twin-executable> .` reads AppUserModelID/RelaunchIconResource through PowerShell 5.1 and compares both HWND icon pixel arrays with the canonical ICO; profiles and windows are synthetic/hidden. The existing manual Windows workflow only adds the step from 0.3.19 and its evidence: no new trigger/job/permission. Release 0.3.19 published and verified.

M37/0.3.16: validated configuration → `main` → `SessionManager` (session cap/matcher capacity, backlog threshold/retention, timer) and `children.ts` (timeouts). `runtimeLimits` adds the cap to the existing boot data for the UI message. `install-native.mjs` checks macOS prebuilds with `macos-prebuild.mjs`, using separate stock Electron, architecture and permissions; fallback without new dependencies. `node scripts/smoke-macos-prebuild.mjs .` checks a copy without builds and a real synthetic PTY, retaining evidence. No product test API/flag or new workflow.

C33 (published release 0.3.13) unifies the name, Windows icon and initial language. `initialLocale.ts` reads the primary preferred language after ready; `SettingsStore` preserves a valid saved value. `build/icon.ico` is packaged in ASAR and selected by BrowserWindow on Windows. Package readers recognize current spaced and historical names; the workflow resolves the name from the source checkout after installation and checks eight launches on the open-fuse twin. The Windows 0.3.1 upgrade probe checks the old installer SHA-256, the same NSIS entry, spaced EXE and shortcut names, removal and synthetic preferences; it is blocked outside GitHub-hosted runners. The workflow runs this upgrade before integrity diagnostics, which can temporarily install the EXE and leave a runner registration; the preexisting-install guard stays enabled. Fuse cleanup uses the exact path and preserves preexisting PIDs. No new workflow or IPC channel.

The M31 menu adjustment uses an explicit View submenu in `editMenu.ts`, retaining zoom and full screen without reload, forceReload or toggleDevTools in development and packages. `editMenu.ts` also uses explicit appMenu and windowMenu submenus, preserving native roles and shortcuts; all labels are in the IT/EN dictionaries. `settings:update` reinstalls the menu in the chosen language without reloading the renderer. `applicationMenu.test.ts` checks all IT/EN labels, menu reinstallation, three platforms and Copy/Paste shortcuts. From 0.3.12 full twin smoke also checks that both reload commands are absent; older packages retain the historical DevTools check. Smoke checks View/Window after each language change before any reload.

M31 (source 0.3.12) extends dragging to `.toolbar` on macOS only, with `no-drag` for view controls and overlays. `node scripts/smoke-window-chrome.mjs .` checks eight IT/EN, theme and 860/1280-width combinations with the C28 fixture and five synthetic sessions. An optional argument selects the renderer or `app.asar`; `--interactive` keeps the window open for native input. `native-window.json` records at most 1000 real BrowserWindow positions/states without content. Assertions in `window-chrome-regions.mjs` require `no-drag` for macOS groups/buttons; the non-draggable Windows toolbar accepts `none` or `no-drag`, always rejecting `drag` on controls. Negative cases preserve this distinction. The probe writes below `RUNNER_TEMP` when available so reports are included in failure artifacts. Automatic CSS, layout and dialog checks do not certify movement or a physical device. Existing manual workflows run the probe after building; on failure they retain the report, positions and synthetic capture for seven days.

C29, formerly M29, absorbs M30. `App` separates the active session from the group anchor: activating a visible pane preserves position and size, with a 2 px internal outline; `overflow: clip` prevents the hidden input from scrolling the frame and title. Side by side and Stacked keep their pair; selecting hidden sessions and Tile can choose a new group. `TerminalView` opens xterm in a padding-free `.term-surface`; the outer container keeps its padding and the xterm root follows row height. After building, `node scripts/smoke-terminal-geometry.mjs .` verifies the Electron renderer with the external C28 fixture, synthetic data and profiles: cell geometry, focus and positions with five synthetic sessions, keyboard destination and border, wheel and actual thumb dragging through CDP, views/fonts/locales/themes, buffers and emulated DPI. No shell, clipboard or personal-data access; this does not replace a physical mouse/trackpad or Codex CLI check. An optional third argument points to an `app.asar` to test the distributed renderer. The probe accounts for controls at the ends of the Windows scrollbar and also tests an inset track emulated on macOS; pressing must grab the thumb without paging before dragging. It records coordinates and scroll positions. Manual packaging workflows run the same regression after building; on failure the Windows workflow retains the JSON report and fixture-only capture for seven days. The macOS fuse test locates the framework with `pathToFuseFile`; package smoke requests CDP closure of the test app before the SIGTERM fallback.

M36/0.3.15: `pasteSafety.ts` decides on already limited text; `pasteConfirmation.ts` manages one decision, invalidation and destination. `terminalEdit.ts` centralizes all pastes and drops, immediately acknowledges Edit before reading the clipboard and retains the payload until the decision. `TerminalView` intercepts paste before xterm. The new dialog does not expose text and maintains Cancel/focus. After building, `node scripts/smoke-multiline-paste.mjs .` uses the external terminal-stream fixture with synthetic clipboard; the optional third argument is an `app.asar` path. In the existing manual workflows the new step follows terminal-stream, retaining only synthetic reports/captures on failure. No new trigger, job, permission or product channel.

C28 keeps all terminals mounted, hiding only unselected panes. `terminalStream.ts` orders the initial snapshot and incoming chunks; it does not filter input or protocol replies. Closing a session destroys its terminal. After building, `node scripts/smoke-terminal-stream.mjs` tests the renderer with a synthetic bridge, without real shells, data or clipboard. Full package smoke also runs `smoke-terminal-protocol.mjs`, with a local Node probe on an isolated PTY. From 0.3.10 the pattern smoke checks locale and theme through `settings:updated` and verifies terminal identity, without reloading the renderer over open PTYs; it retains the reload path for older packages.

`src/main.tsx` mounts `App.tsx`. UI uses the contract in `src/env.d.ts`; `electron/preload.ts` exposes specific operations. `electron/main.ts` registers handlers and delegates to settings, shells and sessions. `sessions.ts` collects output, titles, screen and child-process facts and invokes pure `status.ts` logic. Main publishes updates to the UI.

M7 sends only bounded screen regions to one Node worker for custom regexes; built-in rules stay in main. `customPatterns.ts` coalesces requests per session, cancels jobs on close and suspends a profile that exceeds its budget. Main receives only matching facts; UI receives the usual status metadata and a localized warning code. The four `statusPatterns` limits are validated by `appConfig.ts`; no additional worker files are needed in the package because the static program is bundled into main.js.

The manual Windows workflow runs the full suite, including native PowerShell 5.1/7 comparisons, before build and packaging.

The landing lists shells by platform, including fish, with IT/EN text in `i18n.js` and responsive layout in `site.css`.

The landing is independent of the Electron UI: `preferences.js` applies language and theme before first paint; deferred classic scripts load `i18n.js` before `site.js` for text, attributes and the gallery, including when opening the HTML directly. Its two localStorage keys belong to the site rather than `settings.json`. The structural check also validates syntax and references to UI elements.

For each platform, the landing page offers the newest available stable release with both packages and their checksum file. If the latest release is for macOS only, the Windows links still point to the previous Windows release. When metadata is unavailable or JavaScript is disabled, affected links open the [release list](https://github.com/gloutchov/Plancia-Comandi/releases). The site reads only public GitHub metadata, without an account, credentials, or terminal contents. Preview uses `vite.site.config.ts`, separate from the Electron configuration.

UI does not import `node-pty` or directly access the filesystem. Shared dictionaries use TypeScript to align English keys with Italian ones. The startup screen uses the Italian dictionary until preferences load; C33, component M35, detects the initial language. P2 is completed through C33/C37. `src/shared/csp.ts` describes the renderer policy; Vite injects it into the HTML and main repeats it on the app response headers. `src/shared/legacyIpc.ts` decides whether a pre-M1 message may reach sessions, settings, dialogs or the shell. Responsibility separation does not mean all security boundaries are complete: see [SECURITY_MODEL.md](SECURITY_MODEL.md).

M8 separates `SettingsStore` (normalization), `SettingsFile` (reading/recovery/migration), `privateFile` (writing/backups) and `diagnostics` (metadata). Two new limits are `settings.maxBytes` and `diagnostics.maxBytes`. The main→UI `settings:warning` event exposes no paths or contents and adds no privileged command. Tests interrupt real workers during writes/rename; smoke from 0.3.6 uses a real synthetic-profile failure in both themes and languages.

`full` smoke sets HOME, appData, userData and sessionData before main through a loopback debugger; it uses no personal profiles, credentials or real clipboard. `release` smoke does not open that debugger: the open-fuse twin keeps the `full` path, and the release binary uses renderer CDP only on `127.0.0.1`. From 0.3.7 it adds negative IPC/CSP and permission checks. To test both macOS formats after build and packaging: `node scripts/smoke-macos-formats.mjs release . 0.3.10`. It extracts ZIP, mounts DMG read-only, inspects and launches both outside the checkout, then unmounts the volume. Temporary files remain for review. The existing Windows workflow runs the same smoke on unpacked, portable and installed apps; the manual macOS workflow now includes DMG and ZIP, with no remote run when local checks are equivalent.

In M32/0.3.14 source, `sessions.ts` delegates queries to `childPolling.ts`: one global request for live sessions, none without sessions, normal deadline and 10/20/40/60 s backoff. `children.ts` forwards AbortSignal to the snapshot command only and rejects empty/malformed Windows responses. SessionInfo adds only the `processDetectionUnavailable` boolean; the renderer shows a localized warning without stopping input or other signals. Budgets live in `config/app.config.json` (`childPolling`), validated by `appConfig.ts`. M37/0.3.16 adds `sessions` and `processSnapshot` to the central file, wired to the manager and adapter; P2 is completed through C33/C37; further parameters require a new decision. In the existing manual workflows, the terminal-stream renderer smoke follows the build; no workflow was started during this local preparation.

### 3. Commands and checks

**Release 0.3.20 published, 26 November 2026.** The four packages were built from application commit `c2537da020a67408e620a32944d0487e2a1c3267`. Windows CI checked the GUID, shortcuts, upgrade and package launch. The macOS smoke test opened the DMG and ZIP. The local Explorer check covered the installed app and the downloaded portable. [Release and SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.20) · [Windows x64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787767504) · [macOS ARM64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787772253)

**Release 0.3.19 published, 25 November 2026.** Adds an explicit identity and ICO resource to the Windows taskbar button. [Release and SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.19) at commit `6b77a70d018eeaa59ad64ffc63f913baea5e4b37`; [Windows 45595863728](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45595863728) and [macOS ARM64 45597077290](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45597077290) passed. Windows: 613 tests/5 skipped, PowerShell 5.1/7, native icon probe, installer/portable and upgrade verified. macOS: build and real DMG/ZIP smoke. Portable also tested on local Windows. Four packages and two manifests downloaded again, SHA-256 and six public URLs verified; source ZIP/TAR compared with 224 Git files. No distribution signing or notarization; Linux, Intel macOS and existing personal pinned shortcut icons unverified. Details in the [plan](PLAN.md).

**Release 0.3.18 published, 23 November 2026.** Fit 0.11, web-links 0.12 and React/ReactDOM 19.3.1 are included in the [release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.18) at `16d87d7c0c9944424870f572dcdc3907232483c3`, with Electron 45.4.1. [Windows 45228957575](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228957575) and [macOS ARM64 45228965581](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228965581) succeeded; the notes record package smoke, terminal geometry and verified checksums. Attached are Windows x64 installer/portable, macOS ARM64 DMG/ZIP and two SHA-256 manifests. Checks ran on GitHub runners: no distribution signing or notarization, no Linux or Intel macOS package and no new visual checks on personal machines. The subsequent [PR #26](https://github.com/gloutchov/Plancia-Comandi/pull/26), integrated on 24 November, updates only the toolchain to Vitest 5.1.1; the release version and packages are unchanged. Details in the [plan](PLAN.md).

**Dependabot review, 24 November 2026.** Vitest is pinned to 5.1.1; Vite 6.4.6 and `@types/node` 22.19.1 remain unchanged. The full Windows suite (including PowerShell 5.1/7), build, `check:site` and audit run in the ignored local copy `out/dependabot-review-20261124/`, preserving the main checkout's dependencies. The isolated installation probe for Vite PR #21, without scripts and in dry-run mode, returns `ERESOLVE` for the peer dependency of `@vitejs/plugin-react` 5.1.4. PR #26 integrated into main at `e4384c220ecbe45f39866883926f7d379f4d91c5`; #22 closed as absorbed, #21/#23 closed without merging. Pages `45385967754` succeeded, obsolete branches removed; no new release. Results and limitations are in [PLAN.md](PLAN.md#437-dependabot-pr-review--24-november-2026).

**C33 published, 20 November 2026 — release 0.3.13 (M34/M35 absorbed).** Installed name **Plancia Comandi**, official Windows ICO and initial system language, preserving overrides and preferences. Commit `6bab754c79ced9e530e73e30f8bca59fd55c4ffc`, annotated `milestone/C33` and `v0.3.13` tags, [release 0.3.13](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13), ID `453136648`, published at 21:17:23 (Europe/Rome). [Windows 44792620689](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44792620689): 513 tests/4 skipped, PowerShell 5.1/7 and 0.3.1 upgrade/removal verified. macOS ARM64: 514 tests/3 skipped, eight first launches, upgrade and final package smoke passed. Four binaries without a distribution signing certificate and two SHA-256 manifests downloaded and compared; six public URLs HTTP 200, source archives match all 199 Git files. M33 branch removed. Native Windows visual checks explicitly deferred and disclosed in the notes; Linux, Intel macOS and Gatekeeper on quarantined downloads unverified. Details in the [plan](PLAN.md).

**C31 published, 20 November 2026 — release 0.3.12.** Draggable macOS top bar; Reload, Force Reload and DevTools removed from the menu; immediate IT/EN menu updates with preferences. Commit `eb038ff2fed3e02c195a6e88e83f03dc9c9f48a0`, annotated `milestone/C31` and `v0.3.12` tags, [release 0.3.12](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.12), ID `452884831`, published at 16:56:54 (Europe/Rome). Windows [44763826255](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44763826255): 491 tests/4 skipped, PowerShell 5.1/7, 194 terminal and eight chrome scenarios; unpacked, portable and installed apps verified. macOS: 492 tests/3 skipped, eight ASAR scenarios, full smoke, fuses, startup failures, ZIP/DMG outside checkout and SHA-256. Four unsigned binaries and two manifests downloaded and compared with local files; after publication IDs, sizes and digests unchanged, six public URLs HTTP 200. Source ZIP/TAR match all 191 Git files. M31 branch removed locally and remotely. Native macOS restoration and external displays not separately verified; Windows tested on the runner, Intel macOS/Linux and Gatekeeper on quarantined downloads not verified. Details in the [plan](PLAN.md).

**C29 published, 20 November 2026 — release 0.3.11, M30 absorbed.** Corrected terminal scrolling and display area; selecting a visible pane preserves position, size and title, with a 2 px internal active outline. Commit `023b93414489bd2facdb124d56617ee0faf0600a`, successful [Windows 44728165795](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44728165795): 474 tests/4 POSIX skips, PowerShell 5.1/7, 194 renderer checks, fuses and unpacked/portable/installed-app smoke. macOS ARM64: local suite 475/3 skips, 194 source and 194 ASAR checks, native build and smoke of final DMG/ZIP. Annotated `milestone/C29` and `v0.3.11` tags, remote main and [release 0.3.11](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.11) verified. Four packages without certificate signing and two SHA-256 manifests downloaded again and compared with digests; six public links HTTP 200. Source ZIP/TAR match the tag’s 187 Git files. M29 branch removed locally and remotely. Windows verified on the runner; physical mouse/trackpad, real Codex CLI, Linux, Intel macOS and Gatekeeper on quarantined downloads not separately documented. Details and limits in the [plan](PLAN.md).

**C28 published, 19 November 2026 — release 0.3.10.** Session and view changes preserve the same terminal, with ordered snapshot and concurrent output. Commit `593394a79aadd0e5e33a9acc25962a99f421fc72`, [Windows 44544442665](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544442665) and [macOS ARM64 44544449320](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544449320) verified. Windows: 474 tests passed/4 POSIX skips, PowerShell 5.1/7 and unpacked/portable/installed app; macOS: native build/smoke of unpacked/DMG/ZIP. The final portable also passed local Windows smoke with a synthetic profile. Four unsigned packages and two SHA-256 manifests in the [published release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.10), downloaded again and compared with verified digests. Checks and limits in the [plan](PLAN.md).

From 0.3.9 `smoke-package.mjs` automatically sets and tests all ten development variables, including on the closed-fuse binary; `--development-flags` forces the check only in the harness. Twin smoke also tests that `openDevTools` has no effect and the menu action is absent. `node scripts/smoke-startup-failure.mjs <twin-executable> 0.3.9` injects synthetic failures only through the debugger: IT/EN dialogs, Italian fallback, stderr without raw text and exit 1. The native dialog call is intercepted, not visually verified. Existing manual workflows run these checks without new automatic triggers. Windows smoke records prelaunch instance PIDs and creation times: it preserves them and excludes only those identities from new-process counts; reused PIDs remain detectable.

| Command | Responsibility |
| --- | --- |
| `npm ci` | Lockfile installation. On Windows it does not rebuild `node-pty`; on macOS and Linux postinstall rebuilds it for Electron. Electron's own postinstall downloads the Electron binary. |
| `npm run dev` | Loopback server on `47231` and Electron startup. |
| `npm test` / `npm run test:watch` | Run Vitest once / in watch mode. |
| `npm run build` | `tsc --noEmit` and Vite bundles. |
| `npm run preview` | Renderer web preview; no standalone PTY access. |
| `npm run check:site` | Checks landing, CNAME/canonical/Open Graph/hreflang, relative assets, icons, CSP, release URLs and IT/EN dictionaries. |
| `npm run preview:site` | Serves `docs/` on loopback 4174 under `/Plancia-Comandi/`, without launching Electron. |
| `npm run rebuild` | Rebuild application dependencies for Electron. |
| `npm run dist` | Bundles and package for the current OS. |
| `npm run dist:mac` / `dist:win` / `dist:linux` | Bundles and package for the selected platform. |

There are no npm lint, separate typecheck or e2e scripts. `scripts/package-macos.mjs` describes the unsigned ARM64 DMG and ZIP. `scripts/package-windows.mjs` passes the Windows options to electron-builder without a shell. `scripts/inspect-package.mjs` compares distributed bundles with the built checkout; `scripts/smoke-package.mjs` checks a package on its native OS with temporary data and Node.js 24. Existing tests do not launch the packaged app or verify shells or a live IPC channel. `electron-fuses.test.ts` copies the installed Electron binary, changes only its fuse wire and does not run it. They cover the pure logic of status, views, quoting, drag-and-drop, navigation, central configuration, image files, CSP strings, the gate for IPC that predates M1, the choice to skip the Windows rebuild, the Windows packaging options and the macOS ARM64 options.

The M7 suite launches real Node workers with synthetic data and checks deadlines, errors, cancellation and bounded queues. `smoke-custom-patterns.mjs`, called by native smoke for versions from 0.3.5, checks app/bridge responsiveness during the pathological case, fallback, IT/EN warnings in both themes and recovery. Earlier revisions are not given the pathological fixture because they lack the protection.

### 4. Local and generated files

```text
node_modules/                     Installed dependencies; do not edit manually
dist/                             Generated renderer; ignored by Git
dist-electron/                    Generated main and preload; ignored by Git
release/                          Generated packages; ignored by Git
.vite/, out/, *.log, *.local       Ignored local cache/output/state
.git/                             Git metadata; use Git commands
<Electron userData>/settings.json  Preferences outside checkout, potentially containing private paths
<Electron userData>/settings.json.bak, *.bak  Private recovery copies, never overwritten
<Electron userData>/settings.json.tmp-*      Ignored at restart; may remain after interruption
<Electron userData>/diagnostics.jsonl[.1]    Two bounded local metadata logs
```

`build/` and `docs/screenshots/` contain tracked source assets: they are not disposable output. `package-lock.json` is generated by npm but tracked; change it only for authorized dependency work. Pre-existing changes to both package files remain excluded from the documentation commit. No Git exclusion replaces a secrets check.

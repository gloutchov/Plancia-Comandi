# Avvio rapido desktop / Desktop quick start

## Italiano

La landing mostra i download per ciascuna piattaforma. Se JavaScript è disabilitato o i metadati GitHub non sono disponibili, cerca il pacchetto per la tua piattaforma nell’[elenco delle release](https://github.com/gloutchov/Plancia-Comandi/releases).

C33, release **0.3.13**, unifica nome **Plancia Comandi**, risorsa icona Windows e lingua iniziale: italiano per la prima lingua preferita italiana, inglese altrimenti; una scelta salvata prevale. Per aggiornare senza duplicare l’app vedi [pacchetti e aggiornamento](ISTRUZIONI.md#23-pacchetti-compilati). [Download e SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13) verificati; controllo visivo nativo Windows rimandato con autorizzazione e dichiarato nelle note.

Dalla release 0.3.11 puoi scorrere la cronologia disponibile con rotella/trackpad o trascinando la barra, anche in vista Una. Non serve cambiare vista. Una CLI a schermo intero può usare un buffer alternativo senza cronologia: usa i suoi comandi di scorrimento.

Questa guida porta dal checkout al primo terminale nei sorgenti di Plancia Comandi **0.6.2** (Electron 45.8.2 e Fit 0.11). I pacchetti pubblicati 0.6.1 sono per macOS Apple Silicon. L’installer e il portabile per Windows x64 sono nella release 0.5.1. Entrambe le release includono i checksum SHA-256. La release 0.3.19 corregge l’identità e la risorsa icona del pulsante Windows; proprietà native, icone e pacchetti sono verificati. I collegamenti personali già fissati possono conservare l’icona precedente. I pacchetti sono privi di firma di distribuzione e i pacchetti macOS sono privi di notarizzazione. Per installare i prerequisiti segui prima il capitolo [Installazione](ISTRUZIONI.md#2-installazione).

Dalla release 0.3.12, su macOS puoi spostare la finestra prendendola dal titolo della sessione o dagli spazi liberi della barra superiore, oltre che dal blocco del logo. I pulsanti delle viste e del menu laterale restano cliccabili; terminali, selezioni e finestre di dialogo non trascinano la finestra. Esci dallo schermo intero nativo prima di spostarla. Su Windows resta disponibile la barra del titolo del sistema. I menu seguono subito la lingua IT/EN scelta nell’app; i contenuti di Servizi e i dialoghi di macOS restano gestiti dal sistema. Il menu Vista offre zoom e schermo intero; Reload, Force Reload e Toggle Developer Tools e le relative scorciatoie del menu sono assenti anche durante `npm run dev`.

**Sommario**

- [1. Avviare](#1-avviare)
- [2. Aprire e affiancare terminali](#2-aprire-e-affiancare-terminali)
- [3. Regolare e chiudere](#3-regolare-e-chiudere)

### 1. Avviare

Nella cartella del repository, con Git, Node.js 22.22.2+ della serie 22, 24.15.0+ della serie 24 oppure 26+, npm e strumenti nativi già installati:

```bash
npm ci
npm run dev
```

La landing statica in `docs/` presenta funzioni, shell apribili per piattaforma (inclusa fish), download e manuali; ha sorgenti predisposti per GitHub Pages (C4). Non crea terminali nel browser.

Usa la finestra desktop che si apre. Il sito di sviluppo nel browser non dispone del terminale. Il primo avvio segue la prima lingua preferita dal sistema (italiano per `it`, inglese altrimenti) e il tema del sistema; una preferenza salvata prevale.

### 2. Aprire e affiancare terminali

1. Premi **Nuova sessione**, scegli una **Shell** e una **Cartella**, poi **Apri**.
2. Esegui un comando ordinario nella shell. Per usare una CLI AI, installala e configurala separatamente.
3. Apri una seconda sessione. Premi l'icona **Affiancate**, i due rettangoli uno accanto all'altro. **Incolonnate** mette le stesse due sessioni una sopra l'altra. Da tre sessioni, **Griglia** ne mostra fino a quattro.
4. Clicca nel terminale da usare: il bordo colorato più spesso lo evidenzia e la tastiera scrive nella sessione selezionata. Nelle viste multiple i riquadri restano al loro posto. **Una**, il quadrato, torna alla vista singola finché non ci sono abbastanza sessioni per la vista che avevi scelto.

**Al lavoro**, **In attesa** e **Azione** sono stime: leggi il terminale prima di decidere se un comando è terminato. I comandi possono modificare file e usare la rete con i tuoi permessi.

#### Lavorare in sandbox su macOS Apple Silicon

- **Senza Docker.** In **Nuova sessione** scegli **Scrittura limitata al progetto**. Usi la shell del Mac. La shell può leggere i file accessibili al tuo utente e scrivere nel volume del progetto.
- **Con Docker.** Configura Docker Desktop con **Apple Virtualization framework** e **gRPC FUSE**, poi carica l’immagine Git. In Plancia scegli **Ambiente isolato**. Il terminale parte in `/project` con una home temporanea e la rete disattivata. [Configurazione con Docker](ISTRUZIONI.md#con-docker)

Se il clone è in una cartella ordinaria, selezionala e spunta **Crea o riapri una copia indipendente su APFS quando serve**. File e commit restano nella copia, che si riapre selezionando di nuovo la stessa cartella con la stessa spunta. Per modificare direttamente il clone, seleziona la radice del suo volume APFS dedicato. [Esempio GitHub e recupero dei commit](ISTRUZIONI.md#81-modificare-un-progetto-github-in-sandbox)

### 3. Regolare e chiudere

Guarda l’orario nella barra della sessione attiva per sapere quando Plancia ha valutato lo stato. La freccia accanto al tipo di shell apre motivo, ultima valutazione valida e ultimo output. Il badge **Non aggiornato** resta visibile a dettagli chiusi. In una cattura remota ferma anche l’orario può restare fermo.

Da M37/0.3.16 puoi modificare in `config/app.config.json` il gruppo `sessions` (numero di sessioni, soglia/testo conservato del backlog, intervallo di stato) e `processSnapshot` (timeout Unix/Windows), poi riavviare. I default non cambiano; il limite di sessioni mostrato dall’app segue il file. Su macOS `npm ci` prova la prebuild nel vero Electron e prepara l’helper, evitando Xcode quando compatibile; `npm run rebuild` resta la compilazione esplicita di ripiego.

Incollare o trascinare testo con a capo, anche finale, richiede **Incollare più righe?** quando il programma non ha attivato il bracketed paste. **Annulla** è selezionato inizialmente; Invio lo attiva, Esc o clic fuori annullano. Tab/Shift+Tab passano a **Incolla** e indietro. Confermare invia una volta il testo già acquisito alla sessione indicata; altri incolla durante la scelta sono ignorati. Una riga senza a capo e il bracketed paste attivo restano immediati. Controlla comunque i comandi prima di incollarli.

Nei sorgenti 0.3.14, se compare **Rilevamento dei processi non disponibile**, puoi continuare a usare i terminali: gli altri segnali di stato restano attivi. Il controllo riprova automaticamente con attese crescenti fino a 60 secondi, con i parametri iniziali; una risposta valida rimuove l’avviso. Non è necessario riaprire le sessioni.

In **Impostazioni** scegli lingua, tema, corpo del terminale e avvisi; le preferenze sono salvate automaticamente. Usa la matita o il doppio clic sul nome per rinominare una sessione.

Per tenere il computer attivo mentre una sessione è in esecuzione, scegli **Impostazioni → Energia → Modalità Caffeine**. Lo schermo può spegnersi.

Per chiuderla premi **×** nella sua riga. L'app chiede conferma se la considera al lavoro o in attesa di un'azione. Termina e salva il lavoro prima di uscire dall'app: le sessioni non vengono ripristinate e l'uscita completa non ha una conferma generale per tutte le sessioni.

Per errori del modulo terminale su macOS, ripeti prima `npm ci`; se serve compilare, prepara gli strumenti nativi e usa `npm run rebuild`. Su Linux usa `npm run rebuild`, poi riavvia. Su Windows, se il terminale non parte, ripeti `npm ci`. Approfondimenti nel [manuale](ISTRUZIONI.md) e nel [modello di sicurezza](SECURITY_MODEL.md).

Nella release 0.3.6, un avviso sui pattern personalizzati indica che il rilevamento standard continua. Per svuotare le liste personalizzate e ripristinare il rilevamento usa **Impostazioni → Ripristina i tempi**. La [release 0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6) è pubblicata con pacchetti Windows x64/macOS ARM64 non firmati e checksum verificati.

Dalla versione 0.3.6, se compare un avviso sulle preferenze, le modifiche possono valere solo per la sessione. Chiudi l’app prima del recupero manuale; conserva `settings.json.bak` e consulta il [manuale](ISTRUZIONI.md#6-configurazione). I log locali contengono solo metadati consentiti; nessun invio remoto.

Dai sorgenti 0.3.7 i permessi web non necessari (per esempio posizione e fotocamera) sono negati automaticamente. Non occorre concederli per usare terminali, copia/incolla o notifiche native. Finestre o documenti estranei non possono usare il bridge privilegiato dell’app; le shell mantengono i permessi dell’utente.

Nei pacchetti 0.3.9 demo, DevTools, screenshot e traccia di sviluppo sono disabilitati. Un errore gestito di avvio mostra `STARTUP_FAILED` in un avviso nativo; chiudilo e riprova.

## English

The landing page shows downloads for each platform. If JavaScript is disabled or GitHub metadata is unavailable, find the package for your platform in the [release list](https://github.com/gloutchov/Plancia-Comandi/releases).

C33, release **0.3.13**, unifies the **Plancia Comandi** name, Windows icon resource and initial language: Italian for a primary preferred Italian language, English otherwise; a saved choice takes precedence. To update without duplicate apps see [packages and updating](INSTRUCTIONS.md#23-prebuilt-packages). [Downloads and SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13) verified; native Windows visual checks explicitly deferred and disclosed in the notes.

From release 0.3.11, scroll available history with the wheel/trackpad or by dragging the bar, including in One. No layout change is needed. A full-screen CLI may use an alternate buffer without history: use its own scrolling commands.

This guide takes you from the checkout to your first terminal in Plancia Comandi **0.6.2** source (Electron 45.8.2 and Fit 0.11). The published 0.6.1 packages are for Apple Silicon macOS. The Windows x64 installer and portable package are in release 0.5.1. Both releases include SHA-256 checksums. Release 0.3.19 fixes the Windows button identity and icon resource; native properties, icons and packages are verified. Existing personal pinned shortcuts can retain the previous icon. The packages lack distribution signatures and the macOS packages are unnotarized. Install prerequisites first by following the [Installation](INSTRUCTIONS.md#2-installation) chapter.

From release 0.3.12, on macOS move the window by the session title or free space in the top bar, as well as the logo area. View and sidebar-menu buttons remain clickable; terminals, selections and dialogs do not drag the window. Leave native full screen before moving it. Windows retains its system title bar. Menus immediately follow the IT/EN language chosen in the app; Services contents and macOS dialogs remain managed by the system. The View menu offers zoom and full screen; Reload, Force Reload and Toggle Developer Tools and their menu shortcuts are absent even during `npm run dev`.

**Contents**

- [1. Start](#1-start)
- [2. Open and tile terminals](#2-open-and-tile-terminals)
- [3. Adjust and close](#3-adjust-and-close)

### 1. Start

In the repository folder, with Git, Node.js 22.22.2+ on the 22.x line, 24.15.0+ on the 24.x line, or 26+, npm and native build tools installed:

```bash
npm ci
npm run dev
```

The static landing page in `docs/` presents features, launchable shells by platform (including fish), downloads and manuals; its source is prepared for GitHub Pages (C4). It does not create browser terminals.

Use the desktop window that opens. The development website in a browser has no terminal access. The first start follows the primary preferred system language (Italian for `it`, English otherwise) and system theme; saved preferences take precedence. Use **Settings** to change language.

### 2. Open and tile terminals

1. Click **New session**, choose a **Shell** and **Folder**, then **Open**.
2. Run an ordinary shell command. To use an AI CLI, install and configure it separately.
3. Open a second session. Click the **Side by side** icon, two rectangles next to each other. **Stacked** places the same two sessions one above the other. From three sessions, **Grid** shows up to four.
4. Click inside the terminal you want to use: a thicker colored border highlights it and typing goes to the selected session. In multiple views, panes stay in place. **One**, the square, returns to the single view until there are enough sessions for the view you had chosen.

**Working**, **Idle** and **Action** are estimates: read the terminal before deciding whether a command has finished. Commands can change files and use the network with your permissions.

#### Work in a sandbox on Apple Silicon macOS

- **Without Docker.** In **New session**, choose **Project-only writes**. You use a Mac shell. The shell can read files available to your user and write to the project volume.
- **With Docker.** Set up Docker Desktop with **Apple Virtualization framework** and **gRPC FUSE**, then load the Git image. In Plancia, choose **Isolated environment**. The terminal starts in `/project` with a temporary home and networking disabled. [Docker setup](INSTRUCTIONS.md#with-docker)

If your clone is in an ordinary folder, select it and tick **Create or reopen an independent APFS copy when needed**. Files and commits stay in the copy. Select the same original folder and tick the same option to reopen it. To edit the clone directly, select the root of its dedicated APFS volume. [GitHub example and bringing commits back](INSTRUCTIONS.md#81-edit-a-github-project-in-a-sandbox)

### 3. Adjust and close

Check the time in the active session toolbar to see when Plancia evaluated the status. The arrow beside the shell type opens the reason, last valid evaluation and last output. The **Not updated** badge stays visible when details are collapsed. The time can freeze along with a remote capture.

From M37/0.3.16, edit `sessions` (session count, backlog threshold/retained text, status interval) and `processSnapshot` (Unix/Windows timeouts) in `config/app.config.json`, then restart. Defaults are unchanged; the session-limit message follows the file. On macOS `npm ci` checks the prebuild in actual Electron and prepares its helper, avoiding Xcode when compatible; `npm run rebuild` remains the explicit compilation fallback.

Pasting or dropping text with a line break, including a trailing one, requires **Paste multiple lines?** when the program has not enabled bracketed paste. **Cancel** is initially focused; Enter activates it, while Esc or a click outside cancel. Tab/Shift+Tab move to **Paste** and back. Confirming sends the captured text once to the named session; further pastes during the decision are ignored. One line without a newline and enabled bracketed paste remain immediate. Always check commands before pasting.

In 0.3.14 source, if **Process detection unavailable** appears, keep using the terminals: other status signals remain active. Detection retries automatically with increasing waits up to 60 seconds under default settings; a valid response clears the warning. Sessions do not need reopening.

In **Settings**, choose language, theme, terminal size and alerts; preferences are saved automatically. Use the pencil or double-click a session name to rename it.

To keep the computer awake while a session is running, choose **Settings → Power → Caffeine mode**. The display can turn off.

To close a session, click **×** in its row. The app asks for confirmation when it considers it working or waiting for action. Finish and save your work before quitting the app: sessions are not restored and a full quit has no general confirmation for all sessions.

For terminal-module errors on macOS, repeat `npm ci` first; if compilation is needed, prepare native tools and run `npm run rebuild`. On Linux use `npm run rebuild`, then restart. On Windows, if the terminal does not start, run `npm ci` again. See the [manual](INSTRUCTIONS.md) and [security model](SECURITY_MODEL.md) for details.

In release 0.3.6, a custom-pattern warning means standard detection continues. To empty custom lists and reset detection, use **Settings → Reset timings**. [Release 0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6) is published with unsigned Windows x64/macOS ARM64 packages and verified checksums.

From version 0.3.6, a preference warning may mean changes apply only to the session. Close the app before manual recovery; retain `settings.json.bak` and consult the [manual](INSTRUCTIONS.md#6-configuration). Local logs contain only allowlisted metadata; no remote upload.

From version 0.3.7 source, unnecessary web permissions (for example location and camera) are denied automatically. They are not needed for terminals, copy/paste or native notifications. Foreign windows or documents cannot use the app’s privileged bridge; shells retain the user’s permissions.

In 0.3.9 packages the demo, DevTools, screenshots and development tracing are disabled. A handled startup failure shows `STARTUP_FAILED` in a native dialog; close it and retry.

# Manuale utente — Plancia Comandi

Questo manuale descrive Plancia Comandi **0.6.2** in sviluppo (Electron 45.8.2 e Fit 0.11), un’app desktop per usare più terminali reali e seguirne l'attività. L'app è in sviluppo iniziale; i limiti indicati qui sono parte del comportamento attuale. La traduzione completa è in [INSTRUCTIONS.md](INSTRUCTIONS.md).

C14 aggiunge la quotatura specifica per le sessioni fish; la prova personale e 17 confronti nativi con fish 4.9.3 sono riusciti. La release [0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6) con Electron 45.3.2 è pubblicata con installer/portable Windows x64 e DMG/ZIP macOS ARM64, non firmati e con SHA-256. C13 corregge la quotatura PowerShell dei percorsi con apostrofi Unicode. Il confronto nativo richiesto è riuscito su Windows PowerShell 5.1.26100.33648 e PowerShell 7.6.9, 46 casi per motore; non cambiano i controlli o il formato delle preferenze.

**Sommario**

- [1. Requisiti](#1-requisiti)
- [2. Installazione](#2-installazione)
- [3. Primo avvio](#3-primo-avvio)
  - [3.1 Profili di progetto su macOS](#31-profili-di-progetto-su-macos)
- [4. Sessioni e viste](#4-sessioni-e-viste)
- [5. Stati e avvisi](#5-stati-e-avvisi)
- [6. Configurazione](#6-configurazione)
- [7. Tastiera, clipboard e collegamenti](#7-tastiera-clipboard-e-collegamenti)
- [8. Esempi pratici](#8-esempi-pratici)
  - [8.1 Modificare un progetto GitHub in sandbox](#81-modificare-un-progetto-github-in-sandbox)
- [9. Risoluzione dei problemi](#9-risoluzione-dei-problemi)
- [10. Aggiornamento e rimozione](#10-aggiornamento-e-rimozione)
- [11. Sicurezza e limiti](#11-sicurezza-e-limiti)
- [12. Sviluppo e distribuzione](#12-sviluppo-e-distribuzione)

## 1. Requisiti

Serve un computer desktop con macOS, Windows o Linux e una shell utilizzabile. La finestra ha dimensione minima 860 × 560. Queste sono piattaforme target, non una certificazione di compatibilità per ogni versione del sistema. I pacchetti configurati sono DMG/ZIP per macOS, NSIS/portabile x64 per Windows e AppImage/DEB per Linux; le verifiche reali di distribuzione sono ancora da completare.

Per eseguire i sorgenti servono Git, Node.js con npm e accesso al repository pubblico. Su Windows non serve compilare e non servono diritti di amministratore: `node-pty` 1.1.0 include prebuild N-API per win32-x64 e win32-arm64. Su macOS la compilazione serve solo come ripiego: il postinstall verifica la prebuild N-API nell’Electron di sviluppo e prepara il suo helper. Linux conserva la compilazione perché `node-pty` 1.1.0 non include una prebuild Linux. Le verifiche locali di questa documentazione usano Node.js 24. Electron 45.8.2 richiede almeno Node.js 22.12; la toolchain corrente richiede Node.js 22.22.2+ della serie 22, 24.15.0+ della serie 24 oppure 26+. Non serve installare Electron separatamente: viene scaricato tra le dipendenze. Le CLI che vuoi usare nei terminali, incluse quelle AI, vanno installate e autenticate separatamente.

## 2. Installazione

La landing propone per ogni piattaforma i pacchetti dell’ultima release stabile disponibile con entrambi i pacchetti previsti e il relativo file dei checksum. Se l’ultima release è solo per macOS, i collegamenti Windows continuano a puntare alla release Windows precedente. Quando mancano i metadati o JavaScript è disabilitato, i collegamenti interessati aprono l’[elenco delle release](https://github.com/gloutchov/Plancia-Comandi/releases). Il sito legge solo metadati pubblici GitHub, senza account, credenziali o contenuti dei terminali. L’anteprima usa `vite.site.config.ts`, separata dalla configurazione Electron.


### 2.1 Installare il software necessario

1. Installa **Git** dal [sito ufficiale](https://git-scm.com/downloads), scegliendo il tuo sistema operativo e seguendo l'installer. Su Windows puoi installare anche Git Bash. Apri un nuovo terminale e verifica `git --version`.
2. Installa **Node.js 22.22.2+ della serie 22, 24.15.0+ della serie 24 oppure 26+**, con npm, dal [sito ufficiale](https://nodejs.org/en/download), scegliendo sistema e architettura. Sono i requisiti della toolchain; Electron 45.8.2 richiede almeno Node.js 22.12. Le verifiche locali usano Node.js 24. Riapri il terminale e controlla `node --version` e `npm --version`. npm fa parte della normale installazione Node.js.
3. Prepara gli strumenti nativi solo dove la compilazione serve ancora. Su Windows x64 o arm64 non serve compilare e non servono diritti di amministratore: non installare Python né i Build Tools C++, e `npm ci` non ricompila `node-pty`. Su macOS gli strumenti Xcode servono soltanto se la prebuild manca, è incompatibile o non può essere preparata. Su Linux servono Python, `make` e un compilatore C++, perché `node-pty` 1.1.0 non include una prebuild Linux. Non occorre un compilatore per usare un pacchetto già compilato.
4. Se vuoi una shell opzionale, installala con il suo installer e riavvia Plancia Comandi. Su Windows vengono cercati PowerShell 7 nel `PATH` e Git Bash nelle cartelle standard di Git. La normale Windows PowerShell è la scelta iniziale; su macOS/Linux si usa la shell di login.
5. Se vuoi usare una CLI AI, completa prima la sua installazione e il suo accesso nel normale terminale di sistema. Plancia Comandi non include la CLI, non ne configura l'account e non gestisce le sue credenziali.

Per preparare gli strumenti nativi:

- **Windows:** non installare Python, i Build Tools C++ né le librerie Spectre. Git e Node.js con npm bastano: non serve compilare e non servono diritti di amministratore. `npm ci` scarica Electron e usa le prebuild di `node-pty` in `prebuilds/win32-x64` o `win32-arm64` (`pty.node`, `conpty.node`, `conpty_console_list.node`). Poi esegui `npm test`, `npm run build` e `npm run dev` dalla cartella del progetto. Per costruire i pacchetti Windows x64, prepara l’helper nativo come nel [workflow Windows](.github/workflows/package-windows.yml), poi esegui `node scripts/package-windows.mjs` dopo la build. In `release/` trovi l’installer NSIS `PlanciaComandi-win-0.6.2-x64-setup.exe`, il portabile `PlanciaComandi-win-0.6.2-x64-portable.exe` e l’app scompattata in `win-unpacked/`.
- **macOS:** prova prima `npm ci`. Se la prebuild per l’architettura corrente si carica nell’Electron di sviluppo, l’installazione prepara il permesso di esecuzione del solo `spawn-helper` e salta la ricompilazione. Non occorrono Xcode o diritti di amministratore per questo percorso. Se mancano file, compatibilità o permessi, resta il ripiego con gli strumenti di sviluppo: dalla pagina [Xcode di Apple](https://developer.apple.com/xcode/resources/) installa gli strumenti richiesti e ripeti `npm ci`, oppure usa `npm run rebuild` per forzare la compilazione. Il controllo non avvia l’app né una shell personale.
- **Linux:** `node-pty` 1.1.0 non ha una prebuild Linux. Su Debian e Ubuntu installa `build-essential` e `python3`, poi segui [Compilare ed eseguire su Linux](#24-compilare-ed-eseguire-su-linux). Su Linux non è stata testata di persona.

### 2.2 Ottenere e avviare Plancia Comandi

Con un account GitHub autorizzato al repository:

```bash
git clone https://github.com/gloutchov/Plancia-Comandi.git
cd Plancia-Comandi
npm ci
npm run dev
```

Se il checkout esiste già, apri il terminale nella sua cartella senza clonare un'altra copia. `npm ci` installa le versioni del lockfile. Su Windows non ricompila `node-pty`; su macOS verifica la prebuild e prepara l’helper, con ricompilazione di ripiego; su Linux ricompila per Electron. In tutti i casi scarica il binario di Electron e richiede la rete. Attendi il completamento prima di avviare l'app.

Si apre la finestra desktop. Vite serve anche `http://127.0.0.1:47231/`, ma la pagina nel browser non può aprire terminali: usa la finestra Electron. Per terminare l'ambiente di sviluppo, esci dall'app e interrompi il comando nel terminale che l'ha avviata.

### 2.3 Pacchetti compilati

La release **0.6.1** offre DMG e ZIP per macOS Apple Silicon. La release **0.5.1** offre installer NSIS e portabile per Windows x64 e include **Scrittura limitata al progetto** su Windows 11. Entrambe le release includono un manifesto SHA-256. AppImage e DEB Linux restano target per chi compila dai sorgenti. Il portabile si avvia senza installer. Le preferenze restano nella cartella dati dell’app.

Dopo avere verificato il file per il tuo sistema e la tua architettura, segui le note della release: su macOS apri il DMG e copia l'app in Applicazioni, oppure estrai l'app dallo ZIP; su Windows avvia l'installer e scegli la cartella oppure usa l'eseguibile portabile; su Linux apri il DEB con il gestore pacchetti o assegna all'AppImage il permesso di esecuzione tramite le proprietà del file e avvialo. Installer e portable Windows sono stati provati sul runner GitHub, DMG e ZIP su macOS ARM64 con profili isolati; le procedure Linux restano da verificare.

La distribuzione prevista è non firmata. Gatekeeper e SmartScreen possono mostrare avvisi. Verifica origine e checksum prima di seguire le procedure di apertura previste dal sistema; non disattivare le protezioni globali. Firma, notarizzazione e aggiornamenti automatici non sono configurati.

Nei pacchetti 0.3.13 pubblicati, l’app è **Plancia Comandi.app** su macOS e **Plancia Comandi.exe** nella cartella Windows. I nomi degli archivi `PlanciaComandi-…` restano senza spazi. La finestra Windows usa l’ICO ufficiale, incluso nel pacchetto; l’icona incorporata nell’EXE e l’identificativo dell’app sono conservati. La conferma visiva nativa Windows (finestra, barra delle applicazioni e Alt+Tab) è rimandata su autorizzazione esplicita e indicata come limite nelle note della release.

Nella release **0.3.19**, la finestra Windows assegna anche identità e icona al proprio pulsante nella barra delle applicazioni. L’ICO ufficiale è disponibile come file esterno all’archivio dell’app, leggibile da Windows. Installer e portatile 0.3.19 sono pubblicati con SHA-256 verificati; le proprietà e le icone native sono state confrontate con l’ICO ufficiale, senza modificare installazioni o collegamenti personali. Su un PC dove Explorer ha associato l’identità precedente a Electron, il pulsante può mostrare il vecchio logo anche con l’ICO corretto.

Nella release **0.3.20**, Windows usa `it.plancia.comandi.Desktop` per la versione installata e quella portabile, e `it.plancia.comandi.Dev` durante lo sviluppo. La nuova identità permette a Explorer di associare il pulsante all’app anche dove il vecchio ID era rimasto associato a Electron. L’installer conserva il GUID di aggiornamento e le preferenze. Un pulsante fissato con il vecchio ID può richiedere di essere rimosso e fissato di nuovo dopo l’aggiornamento.

**Aggiornamento ai nomi 0.3.13:** chiudi l’app. Su macOS, se hai `plancia-comandi.app`, rinominala **Plancia Comandi.app** nella stessa cartella prima di copiarvi la nuova app e scegliere la sostituzione: evita di lasciare due bundle affiancati. Su Windows usa il nuovo installer nella cartella esistente; l’identificativo NSIS rimane uguale. Un collegamento creato a mano o fissato alla barra può puntare ancora al vecchio EXE: controllane la destinazione e ricrealo dalla nuova installazione se necessario, senza azzerare le cache del sistema. Il portable non gestisce collegamenti. `settings.json` resta nella cartella dati **Plancia Comandi**, con lingua e tema conservati. Non eliminare quella cartella per cambiare nome.

### 2.4 Compilare ed eseguire su Linux

Su Linux non è stata testata di persona.

1. Installa **Git** e **Node.js 22.22.2+ della serie 22, 24.15.0+ della serie 24 oppure 26+**, con npm, come nei punti 1 e 2 di questo capitolo. Electron 45.8.2 non si installa con una versione di Node più vecchia. I controlli descritti in questi documenti usano Node.js 24.
2. Installa gli strumenti che compilano `node-pty`. Il README di `node-pty` 1.1.0 chiede `make`, `python` e `build-essential`. Su Debian e Ubuntu `build-essential` include già `make`, `gcc` e `g++`. Il pacchetto Python da installare è `python3`: node-gyp lo usa per la ricompilazione che `npm ci` esegue, perché non esiste una prebuild Linux.

```bash
sudo apt-get update
sudo apt-get install -y build-essential python3
```

Su un'altra distribuzione installa l'equivalente di `build-essential` e `python3`.

3. Ottieni i sorgenti dal repository pubblico se non li hai già e, dalla cartella del progetto, installa, prova, compila e avvia:

```bash
git clone https://github.com/gloutchov/Plancia-Comandi.git
cd Plancia-Comandi
npm ci
npm test
npm run build
npm run dev
```

Se il checkout esiste già, non clonarlo di nuovo: esegui gli ultimi quattro comandi nella sua cartella. `npm test` non apre una finestra. `npm run build` controlla TypeScript e genera `dist/` e `dist-electron/`. `npm run dev` apre la finestra desktop.

4. Per il pacchetto Linux esiste lo script `npm run dist:linux`. Dopo test e build produce in `release/` un AppImage e un DEB, con nomi `PlanciaComandi-linux-<versione>-<arch>.AppImage` e `.deb`. Su Linux non è stata testata di persona.

## 3. Primo avvio

1. La finestra parte dall'area di lavoro, senza terminali aperti. Premi **Nuova sessione**.
2. Inserisci un **Nome** facoltativo; se lo lasci vuoto, l'app usa un nome numerato.
3. Per una sessione **Standard**, scegli la **Shell** e la **Cartella**. **Sfoglia** apre il selettore di cartelle. La prima cartella proposta è la home; in seguito viene riproposta l'ultima usata.
4. Premi **Apri** e attendi il prompt. Se la cartella non è valida o il modulo terminale non si carica, correggi l'errore mostrato.
5. Digita un comando nella shell, come faresti nel terminale di sistema.

Le shell dipendono dal computer: **Windows PowerShell**, **PowerShell 7**, **Prompt dei comandi** e **Git Bash** su Windows; **Shell di login**, **zsh**, **bash** e **fish** su macOS/Linux, quando presenti nei percorsi rilevati. La landing riporta lo stesso elenco per piattaforma.

Da 0.3.13, al primo avvio senza una lingua valida salvata, l’app usa la prima lingua preferita del sistema: italiano per `it`, `it-IT` o `it-CH`, inglese per le altre lingue (per esempio `en-GB` o `pt-BR`). Se l’elenco non è disponibile usa il locale applicativo e infine l’inglese. In **Impostazioni** puoi scegliere **Italiano** o **English**: una preferenza già salvata prevale anche dopo un aggiornamento o un cambio della lingua di sistema. Il tema iniziale segue il sistema; puoi forzare **Chiaro** o **Scuro**. La schermata di caricamento precedente alla lettura delle preferenze resta italiana.

Dalla release 0.3.12, su macOS puoi spostare la finestra prendendola dal titolo della sessione o dagli spazi liberi della barra superiore, oltre che dal blocco del logo. I pulsanti delle viste e del menu laterale restano cliccabili; terminali, selezioni e finestre di dialogo non trascinano la finestra. Esci dallo schermo intero nativo prima di spostarla. Su Windows resta disponibile la barra del titolo del sistema.

### 3.1 Profili di progetto su macOS

Su macOS Apple Silicon, scegli il **Profilo** in **Nuova sessione**. Il profilo si applica alla shell, alle CLI e ai processi che queste avviano. Su Windows, quando l’helper di produzione e il suo manifesto SHA-256 sono presenti, **Nuova sessione** può offrire **Scrittura limitata al progetto**. La sessione scrive direttamente nella cartella scelta. L’ACE del SID di quella sessione è aggiunta solo lì e viene tolta alla chiusura dallo stesso helper già verificato. Se la chiusura non finisce, l’avvio successivo toglie solo le cartelle ancora elencate nel registro delle concessioni, e solo se il percorso reale coincide con quello registrato. Se togliere il permesso non riesce, quel record resta e l’avvio successivo riprova. Il permesso dura solo per quella sessione. I file spostati nella cartella dallo stesso disco non ricevono l’ACE. Un file spostato fuori durante la sessione conserva l’ACE ereditata: la sessione può ancora scriverlo finché non si chiude, e dopo la chiusura quel SID non viene riusato. La scansione usa `lstat` senza seguire i collegamenti, prima della concessione e di nuovo dopo. Non vede ciò che compare nello spazio fra le due: se la seconda trova un hard link, una giunzione o un altro reparse point, il permesso viene tolto subito e la sessione non si apre. `git clone --local` e pnpm usano hard link e sono rifiutati in questo profilo. Nel progetto compare `.plancia-tmp` per TEMP e TMP: non viene cancellata e non è nel gitignore del progetto. Git è la rete di sicurezza delle modifiche. Non si aprono due sessioni di scrittura su cartelle annidate o sulla stessa cartella, nemmeno se la prima è ancora in apertura. La scansione degli attributi la fa l’helper già verificato, con il token dell’utente, e l’hash è ricontrollato prima di ogni esecuzione, compresa la concessione, la rimozione e ogni pulizia all’avvio. Una giunzione non viene seguita: l’ACL di una cartella esterna resta com’è. Se una policy lo blocca, il messaggio resta quello dell’helper bloccato.  Nella versione installata l’helper parte dalle risorse dell’app dopo il controllo SHA-256, ricontrollato subito prima dell’avvio. Solo la versione portable lo copia in `%LOCALAPPDATA%\Plancia Comandi\helpers`, con una DACL protetta. La rete di questo profilo resta aperta. **Ambiente isolato** non è disponibile. Un helper bloccato non apre una sessione Standard: quella si apre solo se la scegli tu. Le scritture verso una condivisione di rete o un’unità mappata non sono state provate su Windows. L’app legge build e UBR di Windows con `reg.exe` prima di offrire il profilo: se quella lettura non finisce in tempo, se `reg.exe` fallisce o se non restituisce la build, **Scrittura limitata al progetto** non compare. La sessione usa l’helper con token ristretto, SID di sessione, ACE sulla cartella scelta e Job. **Ambiente isolato** non è disponibile su Windows.

| Profilo | Come funziona |
| --- | --- |
| **Standard** | Apre una shell con i normali permessi del tuo utente nella cartella scelta. |
| **Scrittura limitata al progetto** | Usa Seatbelt, la sandbox di macOS, anche con Docker spento. Puoi usare la shell e gli strumenti installati sul Mac. Le letture seguono i permessi del tuo utente e le scritture sono limitate al volume di lavoro. I programmi che usano servizi macOS o socket locali potrebbero comportarsi diversamente. |
| **Ambiente isolato** | Usa Docker Desktop. Il container Linux parte in `/project` con il solo volume di lavoro condiviso dal Mac, una home temporanea e la rete disattivata. Gli strumenti disponibili dipendono dall’immagine. Puoi incollare testo. Le immagini dagli appunti e il trascinamento di file del Mac sono disattivati. |

Un **volume APFS dedicato** è un filesystem con una propria radice. Può stare sullo stesso disco fisico del Mac. Una cartella come `~/Progetti/mio-progetto` si trova normalmente sullo stesso volume della tua home. Per lavorare in un profilo protetto su una cartella ordinaria, spunta **Crea o riapri una copia indipendente su APFS quando serve**. La prima volta Plancia crea un volume separato per la copia. Per scrivere direttamente nel progetto, seleziona la radice del volume APFS a esso dedicato in `/Volumes`.

Le copie persistono in `protected-workspaces`, nella cartella dati di Plancia. Per riaprirne una, seleziona di nuovo la cartella originale e spunta la stessa opzione. Chiudi la sessione in uso prima di riaprire la stessa copia con l’altro profilo. File e commit restano nella copia, che ha un proprio repository Git. La copia iniziale importa commit, tag, branch e file della cartella di lavoro. Ricrea lo stato dell’area di staging se ti serve.

In `projectIsolation` puoi configurare la capacità massima della copia (`imageSizeMiB`, 8192 MiB), le scadenze dei comandi (`commandTimeoutMs`, 15000 ms, e `gitTimeoutMs`, 120000 ms) e l’immagine Docker (`dockerImage`).

### 3.2 Prova manuale su Windows 11 da utente standard

Il runner `windows-2025` di CI ha diritti di amministratore. Una run verde non dimostra il comportamento con un account standard. Su Windows 11, con un account che non è amministratore:

1. Installa il pacchetto NSIS per utente. Il programma di installazione non deve chiedere l’elevazione UAC: `perMachine` è false e il pacchetto non richiede il livello di esecuzione amministratore.
2. Apri **Nuova sessione**, scegli **Scrittura limitata al progetto**, una cartella locale di tua proprietà e **Prompt dei comandi**.
3. Esegui `exit 7`. Il codice di uscita della shell è 7.
4. Una scrittura in una cartella del profilo utente fuori da quella scelta, e una scrittura in `HKCU\Software\…`, devono essere negate.
5. Durante `ping`, Ctrl+C interrompe `ping` e lascia la shell utilizzabile (`echo ok`).
6. Chiudi la sessione e controlla in Gestione attività che non restino `ping.exe` né `plancia-win-launch.exe`.
7. Se l’helper è bloccato, il dialogo mostra il messaggio di blocco e non apre una sessione **Standard**.

Segui l’[esempio con un progetto clonato da GitHub](#81-modificare-un-progetto-github-in-sandbox) per aprire i due profili e riportare un commit nel clone originale.

## 4. Sessioni e viste

Con i default puoi tenere fino a **12 sessioni**, contando anche quelle terminate ma non ancora chiuse. `sessions.maxSessions` permette da 1 a 32 sessioni dopo il riavvio; il messaggio di limite mostra il valore configurato. Se raggiungi il limite, chiudine una prima di crearne un'altra.

- **Selezionare:** clicca una riga nella barra laterale, il titolo o il contenuto di un terminale. Il bordo colorato più spesso indica la sessione attiva, a cui è indirizzata la tastiera. Nelle viste multiple, attivare un riquadro già visibile conserva la sua posizione e quella degli altri.
- **Rinominare:** premi la matita **Rinomina** o fai doppio clic sul nome. Premi Invio o sposta il focus per salvare; Esc annulla. Il nome è limitato a 80 caratteri.
- **Vista Una:** icona di un quadrato. Mostra solo la sessione selezionata.
- **Vista Affiancate:** icona di due rettangoli affiancati. All’apertura mostra la sessione selezionata e la successiva. Il pulsante è disattivato se c'è una sola sessione; il tooltip dice di aprirne almeno due.
- **Vista Incolonnate:** icona di due rettangoli uno sopra l'altro. Mostra le stesse due sessioni, una sopra l'altra. Anche questo pulsante è disattivato con una sola sessione.
- **Vista Griglia:** icona di quattro quadrati. Si attiva da tre sessioni in su. Con tre sessioni il quarto riquadro resta vuoto. Sotto le tre sessioni il pulsante è disattivato e il tooltip chiede di aprirne almeno tre.
- **Quali sessioni si vedono:** quando apri una vista multipla, il gruppo parte dalla sessione selezionata e segue l’ordine della barra laterale, ricominciando dall’inizio dopo l’ultima. Una sessione non compare due volte. Cliccare un riquadro già visibile, o la sua riga nella barra laterale, cambia solo la sessione attiva. Affiancate e Incolonnate conservano la coppia e l’ordine passando dall’una all’altra. Se scegli nella barra laterale una sessione nascosta, viene mostrato un nuovo gruppo che parte da quella sessione; anche il comando **Affianca** sceglie esplicitamente una nuova coppia.
- **Vista ricordata:** la scelta resta salvata. Se le sessioni aperte non bastano, vedi **Una** e il pulsante della vista scelta è disattivato; quando le sessioni diventano sufficienti, quella vista torna da sola. Se invece chiudi sessioni e la vista non è più possibile, la scelta diventa **Una** e viene salvata così.
- **Affianca:** l'icona delle colonne nella riga, oppure Command-clic su macOS o Ctrl-clic sugli altri sistemi, seleziona quella sessione e passa ad **Affiancate**, se esiste almeno un'altra sessione. Con una sola sessione il pulsante è disattivato.
- **Chiudere:** premi **×** nella riga. Se lo stato è **Al lavoro** o **Azione**, compare una conferma; negli altri stati la chiusura è immediata. Il processo del terminale viene interrotto.

Dalla versione 0.3.10, passare a un’altra sessione o cambiare vista conserva il terminale e il suo output già visualizzato. Anche le sessioni nascoste continuano a elaborare l’output; tornare a una sessione non deve inserire vecchie risposte di controllo nel prompt o nell’input della CLI. La chiusura della sessione libera il terminale. Gli smoke nativi Windows/macOS usano programmi sintetici su PTY; non certificano ogni possibile scenario di Codex CLI. Il riscontro personale non dettaglia separatamente i due scenari né versioni e piattaforme. Consulta verifiche e limiti C28 in [PLAN.md](PLAN.md).

Dalla release 0.3.11, C29 include anche il requisito M30. Con cronologia disponibile, usa la rotella/il trackpad oppure trascina la barra verticale: lo scorrimento funziona già in **Una**, senza passare a un’altra vista. Il testo e il cursore restano nell’area utile dopo un cambio vista, font o dimensione della finestra. Una barra inattiva è normale quando non c’è cronologia. Le CLI a schermo intero possono usare un buffer alternativo senza scrollback; lo scorrimento dipende allora dai comandi della CLI. Le verifiche sintetiche e i limiti delle prove su sistemi reali sono in [PLAN.md](PLAN.md). La release 0.3.11 è pubblicata con pacchetti Windows x64/macOS ARM64 e checksum verificati.

Limite xterm 5: dopo grandi ridimensionamenti, un buffer alternativo attivato in seguito può conservare la capacità di righe della vista precedente. Nella sonda locale sono rimaste 22 righe extra; altro output non aumenta quel buffer. L’app non aggiunge una cronologia al programma a schermo intero.

Un processo uscito lascia visibile **Terminata** con il codice di uscita. Puoi leggere l'output prima di chiudere la sessione. Per riavviare il lavoro apri una nuova sessione.

All'uscita completa le sessioni vengono terminate e non sono ripristinate. Nomi, selezione e output non sono salvati per il prossimo avvio. La vista scelta sì. Su macOS chiudere l'ultima finestra lascia normalmente attiva l'app e le sue sessioni; uscire dall'app le termina. Non c'è una conferma generale di uscita che controlli tutte le sessioni.

## 5. Stati e avvisi

| Stato | Significato stimato |
| --- | --- |
| Avvio | Non è ancora arrivato output, entro il tempo iniziale previsto. |
| Al lavoro | Il programma produce output o ci sono segnali di lavoro. |
| In attesa | Non ci sono segnali recenti di lavoro, oppure è riconosciuto un prompt. |
| Azione | Il titolo o le ultime righe suggeriscono una richiesta di intervento. |
| Terminata | Il processo è uscito. |

L'app valuta in ordine: uscita del processo, fase iniziale, richiesta di intervento, titolo animato/di lavoro, indicatori nelle ultime righe, prompt riconosciuto, burst di output, processo figlio sullo schermo normale e infine assenza di attività. Un titolo di lavoro fermo viene ignorato dopo 3 secondi; un indicatore ancora visibile può mantenere **Al lavoro** fino a 12 secondi dall'output. Un prompt riconosciuto usa 280 ms; un burst di output usa 900 ms. Il processo figlio silenzioso mantiene il lavoro per 8 secondi nel buffer normale, non nel TUI a schermo intero. I tempi sono modificabili.

La richiesta di azione resta visibile almeno 1,8 secondi per ridurre lo sfarfallio. Le informazioni sui processi figli sono rilevate circa ogni 2,5 secondi con strumenti del sistema; non sono istantanee.

In **Impostazioni → Avvisi** puoi attivare separatamente **Notifica di sistema** e **Pallino nella barra**. L'app segnala una sessione che torna in attesa dopo un lavoro abbastanza lungo o che richiede un'azione, se non è quella attiva con finestra a fuoco. Il lavoro più breve di 1,6 secondi non genera l'avviso di ritorno in attesa; una richiesta di azione può segnalarlo comunque. Il primo prompt non genera notifiche.

L’orario nella barra della sessione attiva indica l’ultima valutazione. Una sessione **In attesa** può continuare a ricevere valutazioni anche senza output. Dopo 8 secondi senza una valutazione valida, con i valori predefiniti, il badge mostra **Non aggiornato**. Apri **Dettagli dello stato** con la freccia accanto al tipo di shell della scheda. Le righe mostrano motivo, ultima valutazione valida e ultimo output del terminale. Quando lo stato è scaduto, il motivo include l’ultima fase stimata. Per usare la tastiera, raggiungi la freccia con Tab e premi Invio o Spazio. I dettagli partono chiusi e gli aggiornamenti periodici conservano la scelta per ciascuna sessione.

Alla ripresa, Plancia mostra la valutazione corrente e omette gli avvisi di completamento del periodo di interruzione. Una sessione terminata resta **Terminata**. Se l’orario resta fermo nell’immagine ricevuta a distanza, confrontalo con quello della finestra locale. La cattura può mostrare un fotogramma precedente.

Una sessione affiancata ma non attiva può ancora generare avvisi. Il pallino si azzera quando guardi la sessione con la finestra a fuoco; cliccare una notifica riporta alla sessione. Gli avvisi di sistema dipendono dalle autorizzazioni del sistema operativo e, su Linux, dal servizio notifiche disponibile.


## 6. Configurazione

### 6.1 Preferenze dell'interfaccia

Apri **Impostazioni** per applicare e salvare subito le modifiche. **Corpo del terminale** va da 11 a 22, con valore iniziale 14. **Mostra il motivo dello stato** aggiunge il motivo al suggerimento del badge. Per leggere motivo e orari direttamente, apri la freccia della scheda. **Ripristina i tempi** ripristina i parametri del rilevamento, inclusi i pattern.

In **Impostazioni → Energia**, spunta **Modalità Caffeine**. La preferenza è disattivata all’inizio e la scelta viene salvata. Plancia chiede al sistema di evitare lo standby automatico quando almeno una sessione è in esecuzione, anche se il terminale è in attesa o la finestra è nascosta. Disattiva l’opzione per rilasciare subito il blocco. Il blocco si rilascia anche quando chiudi l’ultima sessione in esecuzione, quando la sua shell termina o quando esci dall’app. Lo schermo può spegnersi. La sospensione manuale e le politiche di alimentazione del sistema hanno la precedenza.

Il file centrale delle preferenze utente è `settings.json` nella directory restituita da Electron come `userData`. Usa **Apri il file di configurazione** per trovare il percorso effettivo. Le posizioni ordinarie sono:

| Sistema | Percorso ordinario |
| --- | --- |
| macOS | `~/Library/Application Support/Plancia Comandi/settings.json` |
| Windows | `%APPDATA%/Plancia Comandi/settings.json` |
| Linux | `$XDG_CONFIG_HOME/Plancia Comandi/settings.json`, oppure `~/.config/Plancia Comandi/settings.json` |

Sono salvati `theme`, `locale`, `layout`, `fontSize`, `caffeine`, `notifyDesktop`, `notifyBadge`, `showReasons`, `lastShellId`, `lastCwd` e `status`. Tema iniziale `system`, lingua ricavata dal sistema (`it` oppure `en`), vista `single`, avvisi entrambi attivi, motivo nascosto. `layout` accetta `single`, `split`, `stack` o `grid`; un valore sconosciuto torna a `single`. L'ultima shell e cartella sono riutilizzate per nuove sessioni; un identificatore di shell non disponibile ripiega sulla prima scelta rilevata. Le shell Unix vengono avviate come login shell (`-l`); su Windows la scelta iniziale è Windows PowerShell con `-NoLogo`.

**Recupero delle preferenze dalla versione 0.3.6**

Il salvataggio scrive prima un file temporaneo nella stessa cartella e poi sostituisce `settings.json`. Un errore prima della sostituzione preserva l’ultima configurazione; lingua, tema e altre modifiche restano applicate solo alla sessione corrente e compare un avviso. Un successivo salvataggio riuscito rimuove l’avviso. La sostituzione non garantisce la persistenza dopo un guasto dell’alimentazione o del filesystem.

1. Chiudi l’app prima di modificare o recuperare un file a mano. Le posizioni sopra indicano la cartella; se `settings.json` esiste, **Apri il file di configurazione** la mostra nel gestore file. Poi esci dall’app.
2. Se JSON/UTF-8 non è valido, la radice non è un oggetto o il file supera `settings.maxBytes`, il file corrente viene spostato in `settings.json.bak` prima di usare i default. Se il nome esiste già, viene creato un altro nome univoco che termina con `.bak`; i backup precedenti non vengono sovrascritti. Controlla la copia, correggila se necessario e ripristinala come `settings.json` solo con l’app chiusa. Le copie possono contenere percorsi e pattern privati: non condividerle automaticamente.
3. Se l’app non riesce a leggere o preservare il file, non lo sovrascrive. L’avviso **Preferenze non disponibili** indica che le modifiche restano in memoria fino all’uscita. Verifica permessi, spazio libero e che `settings.json` sia un file regolare, poi riavvia. I link simbolici sul file sono rifiutati.
4. Se compare **Impossibile salvare le preferenze**, correggi il problema di accesso o spazio e modifica nuovamente una preferenza per riprovare; l’ultima configurazione salvata resta disponibile. Dopo una chiusura improvvisa può restare un `settings.json.tmp-*`: non viene caricato come configurazione. Conservalo per il controllo e gestiscilo solo con l’app chiusa.

La migrazione da `Molo`/`molo` conserva l’originale e salva atomicamente solo i campi riconosciuti. Un vecchio file corrotto entro il limite viene copiato in `.bak` nella nuova cartella; un vecchio file troppo grande o non leggibile resta nella posizione originale, con scritture bloccate per la sessione. I nuovi file hanno modalità `0600` su Unix e le nuove cartelle `0700`; su Windows contano le ACL del profilo, non i bit POSIX.

Nella stessa cartella trovi `diagnostics.jsonl` e, dopo la rotazione, `diagnostics.jsonl.1`: al massimo `diagnostics.maxBytes` per file per i log generati dall’app. Contengono timestamp, evento fisso, codice di sistema ammesso e, quando disponibile, un’operazione ammessa. Il messaggio grezzo, lo stack, ambiente, percorsi, appunti e output del terminale non vengono salvati; i codici non riconosciuti diventano `UNKNOWN`. Se il log locale non è scrivibile, la console riceve gli stessi soli metadati. Nessun invio remoto. Questo filtro riguarda i messaggi gestiti dall’app: output delle shell, dipendenze e diagnostica Electron/sistema restano fuori dal suo controllo.

Chiudi l'app prima di modificare il JSON a mano, conserva una copia se contiene personalizzazioni e riavvia dopo il salvataggio. Non c'è ricaricamento automatico del file. Un file mancante o illeggibile/non valido usa i valori predefiniti; un'ultima cartella inesistente ripiega sulla home. Se non esiste il file attuale, l'app cerca e copia quello delle vecchie cartelle `Molo`/`molo`, lasciando l'originale.

### 6.2 Tempi e pattern avanzati

Valori numerici in millisecondi, salvo le due soglie di quantità. I nomi sotto corrispondono alle chiavi JSON dentro `status`.

| Chiave | Default | Intervallo | Uso |
| --- | --- | --- | --- |
| `quietTimeoutMs` | 900 | 200–30000 | Silenzio dopo un burst. |
| `promptIdleTimeoutMs` | 280 | 50–10000 | Attesa per prompt riconosciuto. |
| `busyMarkerQuietMs` | 12000 | 500–120000 | Indicatore di lavoro ancora visibile. |
| `childQuietTimeoutMs` | 8000 | 500–120000 | Figlio silenzioso nel buffer normale. |
| `startupGraceMs` | 800 | 0–10000 | Fase precedente al primo output. |
| `titleBusyMaxMs` | 3000 | 500–60000 | Durata massima di fiducia in un titolo fermo. |
| `burstBytes` | 16 | 1–500 | Soglia di lunghezza del chunk, misurata dal codice come lunghezza della stringa. |
| `burstCount` | 3 | 1–20 | Numero di chunk nella finestra. |
| `burstWindowMs` | 500 | 50–5000 | Finestra per contare i chunk. |
| `minBusyForNotifyMs` | 1600 | 0–60000 | Lavoro minimo per l'avviso di ritorno in attesa. |
| `attentionHoldMs` | 1800 | 0–10000 | Tenuta dello stato Azione. |

Esempio di file parziale senza credenziali:

```json
{
  "theme": "system",
  "locale": "it",
  "status": {
    "quietTimeoutMs": 900,
    "extraIdlePatterns": ["^ready>"],
    "extraBusyPatterns": ["compiling"],
    "extraAttentionPatterns": ["allow this edit"]
  }
}
```

I campi mancanti ricevono valori predefiniti; i numeri vengono arrotondati e limitati all’intervallo. Le tre liste aggiungono regex JavaScript alle regole integrate, senza sostituirle: massimo 40 stringhe per lista, ciascuna da 1 a 299 caratteri; elementi fuori limite vengono esclusi come nelle versioni precedenti. Il testo esaminato è limitato alle ultime 4096 unità stringa visibili: idle usa l’ultima riga non vuota, busy le ultime 10 righe e attention le ultime 12. Le regex sintatticamente errate vengono ignorate, con un avviso; quelle valide continuano a funzionare. Il risultato personalizzato arriva in modo asincrono; nell’attesa valgono le regole integrate, quindi la stima può aggiornarsi leggermente dopo l’output.

Se il matching impiega troppo tempo o non è disponibile, compare un avviso sopra i terminali: le tre liste personalizzate sono sospese per tutte le sessioni e il rilevamento standard resta attivo. Le PTY e il bridge continuano a funzionare. La sospensione resta fino a un cambiamento delle liste o al riavvio; cambiare solo lingua, tema o tempi non la annulla. Per recuperare, correggi i pattern con l’app chiusa e riavvia, oppure usa **Impostazioni → Ripristina i tempi**, che ripristina tutti i parametri del rilevamento e svuota anche le tre liste. Un riavvio con lo stesso pattern costoso può sospenderlo nuovamente. I pattern sono segnali euristici, non controlli di esecuzione dei comandi.

### 6.3 File di configurazione dell'app

M37/0.3.16 aggiunge i gruppi `sessions` e `processSnapshot`. I sei campi accettano solo numeri finiti: assenza, stringhe, booleani o valori non finiti usano i default; i numeri sono arrotondati e limitati. `retainedBacklogChars` non supera mai `maxBacklogChars`, anche quando manca. I default conservano il comportamento 0.3.15. Il limite del backlog riguarda lo storico per sessione, non il chunk live o tutta la memoria dell’app. Gli altri parametri ancora nei moduli restano fuori da questa milestone.

Nei sorgenti M32/0.3.14 il rilevamento dei processi figli usa una sola interrogazione condivisa tra le sessioni vive, comprese quelle nascoste. Senza sessioni vive, oppure quando tutte sono terminate o in chiusura, non vengono avviate interrogazioni; quella in corso viene annullata. L’apertura di un’altra sessione non anticipa la scadenza. Con i default il controllo successivo parte almeno 2500 ms dopo la risposta precedente. Dopo gli errori attende 10, 20, 40 e poi 60 secondi, senza richieste sovrapposte.

Al terzo errore consecutivo compare **Rilevamento dei processi non disponibile. Gli altri segnali di stato restano attivi.** I terminali, l’input e il rilevamento da output/titolo continuano a funzionare; il segnale dei processi diventa sconosciuto. I tentativi proseguono automaticamente e la prima risposta valida rimuove l’avviso e ripristina l’intervallo ordinario. La funzione non elude permessi o policy Windows; la prova specifica di Constrained Language Mode su Windows 11 e di AppLocker non è stata eseguita su questo Mac.

`config/app.config.json`, nella cartella dell’applicazione, raccoglie i limiti di appunti, trascinamento, input e pattern personalizzati. Non contiene segreti. All’avvio l’app legge il file e ignora le chiavi sconosciute; i campi mancanti o non numerici usano i default, mentre i valori numerici vengono arrotondati e limitati agli intervalli. Una modifica richiede il riavvio. Nell’app installata lo stesso file sta in `resources/config`, fuori dall’archivio interno, così si può modificare senza ricompilare.

| Chiave | Default | Intervallo | Uso |
| --- | --- | --- | --- |
| `sessions.maxSessions` | 12 | 1–32 | Sessioni massime, comprese le terminate non rimosse; anche capacità delle richieste di matching pendenti. |
| `sessions.maxBacklogChars` | 300000 | 1000–2000000 | Soglia del backlog per sessione, in unità stringa JavaScript. |
| `sessions.retainedBacklogChars` | 250000 | 1000–maxBacklogChars | Testo conservato dopo il superamento della soglia; mai maggiore della soglia, anche se il campo manca. |
| `sessions.statusIntervalMs` | 400 | 100–5000 | Intervallo di valutazione della fase, in ms. |
| `sessions.statusHeartbeatMs` | 2000 | 1000–20000, almeno l’intervallo di valutazione | Invio periodico delle valutazioni invariate, in ms. |
| `sessions.statusStaleAfterMs` | 8000 | 3000–120000, almeno tre intervalli di invio | Età dalla quale una valutazione è **Non aggiornato**, in ms. |
| `processSnapshot.unixTimeoutMs` | 4000 | 500–60000 | Timeout di `ps`, in ms. |
| `processSnapshot.windowsTimeoutMs` | 8000 | 500–60000 | Timeout del comando PowerShell di snapshot, in ms. |
| `clipboardImages.directoryName` | `clipboard-images` | un solo tratto di percorso: lettere minuscole, cifre e trattini | Cartella creata dentro i dati utente, non un percorso assoluto. |
| `clipboardImages.filePrefix` | `img` | lettera minuscola iniziale, poi lettere, cifre o trattini | Prefisso dei file `prefisso-tempo-codice.png`. |
| `clipboardImages.maxBytes` | 12582912 | 65536–33554432 | Dimensione massima dell'immagine letta dagli appunti e del PNG salvato. |
| `clipboardImages.maxEdgePx` | 8000 | 256–16000 | Lato massimo, in pixel, dell'immagine accettata. |
| `clipboardImages.maxKeep` | 40 | 1–200 | Quante immagini recenti tenere. |
| `clipboardImages.maxAgeHours` | 24 | 1–720 | Dopo questo tempo le immagini generate vengono eliminate. |
| `terminal.maxWriteChars` | 200000 | 1000–1000000 | Lunghezza massima di una scrittura al terminale. L'incolla è più corto di 12 caratteri, così i marcatori dell'incolla fra parentesi ci stanno. |
| `drop.maxFiles` | 20 | 1–50 | Quanti file trascinati inserire. |
| `drop.maxPathChars` | 4096 | 32–32767 | Lunghezza massima di un singolo percorso trascinato. |
| `settings.maxBytes` | 262144 | 16384–1048576 | Dimensione massima prima della lettura JSON/UTF-8, in byte; i numeri finiti sono arrotondati e limitati all’intervallo. |
| `diagnostics.maxBytes` | 65536 | 4096–1048576 | Limite per ciascuno dei due log locali a rotazione, in byte. |
| `statusPatterns.budgetMs` | 50 | 10–250 | Budget in millisecondi per compilazione e matching di una richiesta; allo scadere si sospendono i pattern personalizzati. |
| `statusPatterns.startupTimeoutMs` | 2000 | 500–10000 | Attesa massima per l’avvio del servizio di matching, separata dal budget della richiesta. |
| `statusPatterns.maxInputChars` | 4096 | 256–32768 | Massimo testo visibile copiato prima di selezionare le righe da esaminare. |
| `statusPatterns.workerMemoryMb` | 32 | 16–128 | Limite della memoria old-generation del motore JavaScript in MB; non è un limite globale alla memoria dell’app. |
| `childPolling.intervalMs` | 2500 | 1000–60000 | Attesa minima dopo uno snapshot riuscito, in ms. |
| `childPolling.initialBackoffMs` | 10000 | 10000–60000 | Attesa dopo il primo errore, in ms. |
| `childPolling.maxBackoffMs` | 60000 | initialBackoffMs–60000 | Tetto del raddoppio dopo gli errori; mai inferiore al valore iniziale. |
| `childPolling.unavailableAfter` | 3 | 1–10 | Errori consecutivi prima dell’avviso. |

I quattro campi `childPolling` accettano solo numeri finiti: valori mancanti o di altro tipo usano il default; i numeri sono arrotondati e limitati. L’attesa effettiva dopo un errore non è mai inferiore a `intervalMs`. **Ripristina i tempi** modifica solo le preferenze di stato, non questi parametri del file centrale.

Esempio senza segreti:

```json
{
  "clipboardImages": {
    "directoryName": "clipboard-images",
    "filePrefix": "img",
    "maxBytes": 12582912,
    "maxEdgePx": 8000,
    "maxKeep": 40,
    "maxAgeHours": 24
  },
  "terminal": {
    "maxWriteChars": 200000
  },
  "drop": {
    "maxFiles": 20,
    "maxPathChars": 4096
  },
  "statusPatterns": {
    "budgetMs": 50,
    "startupTimeoutMs": 2000,
    "maxInputChars": 4096,
    "workerMemoryMb": 32
  },
  "childPolling": {
    "intervalMs": 2500,
    "initialBackoffMs": 10000,
    "maxBackoffMs": 60000,
    "unavailableAfter": 3
  },
  "sessions": {
    "maxSessions": 12,
    "maxBacklogChars": 300000,
    "retainedBacklogChars": 250000,
    "statusIntervalMs": 400,
    "statusHeartbeatMs": 2000,
    "statusStaleAfterMs": 8000
  },
  "processSnapshot": {
    "unixTimeoutMs": 4000,
    "windowsTimeoutMs": 8000
  }
}
```

## 7. Tastiera, clipboard e collegamenti

| Azione | macOS | Windows / Linux |
| --- | --- | --- |
| Nuova sessione | Command+T | Ctrl+Shift+T |
| Chiudi attiva | Command+W | Ctrl+Shift+W |
| Una / Affiancate / Incolonnate / Griglia | Command+\ | Ctrl+Shift+D |
| Impostazioni | Command+, | Ctrl+Shift+, |
| Affianca una riga | Command-clic | Ctrl-clic |
| Copia selezione | Command+C | Ctrl+Shift+C, oppure Ctrl+C se c'è una selezione |
| Incolla | Command+V | Ctrl+Shift+V |
| Interrompi il comando | Control+C | Ctrl+C senza selezione |

Su macOS la barra dei menu ha **Modifica**, con **Annulla**, **Ripeti**, **Taglia**, **Copia**, **Incolla** e **Seleziona tutto**. Le etichette seguono la lingua dell'app. Il menu **Vista** mantiene zoom e schermo intero; **Reload**, **Force Reload** e **Toggle Developer Tools** sono rimossi, insieme alle relative scorciatoie del menu, sia nei pacchetti sia durante `npm run dev`. **Vista**, **Finestra** e le voci del menu **Plancia Comandi** su macOS seguono la lingua scelta nelle Impostazioni dell’app, indipendentemente dalla lingua del sistema. Il cambio IT/EN aggiorna subito i menu, senza riavviare o ricaricare l’interfaccia. Anche Informazioni, Nascondi, Esci, le azioni di zoom e quelle della finestra sono tradotte. Il contenuto dinamico di **Servizi** e i dialoghi del sistema restano gestiti da macOS. Per applicare un aggiornamento dei sorgenti riavvia `npm run dev`. Su Windows e Linux la barra si apre con Alt; **Copia** e **Incolla** usano Ctrl+Shift+C e Ctrl+Shift+V, così Ctrl+C resta libero per il comando.

Il tasto destro sul terminale apre **Copia** e **Incolla**. **Copia** è disattivata se non c’è una selezione. Copia e incolla passano dagli appunti di sistema. L’incolla usa xterm.js e conserva i marcatori del bracketed paste quando il programma lo ha attivato. Da M36/0.3.15 il testo contenente LF o CR, anche una sola riga con a capo finale, richiede conferma quando il bracketed paste effettivo è disattivato. Vale per scorciatoia, **Modifica → Incolla**, menu contestuale, incolla nativo e testo trascinato. Una riga senza a capo e il bracketed paste attivo restano immediati. Controlla sempre i comandi e la loro provenienza: il bracketed paste dipende dal programma che riceve il testo e non rende sicuro un testo arbitrario. Una raffica di incolla molto oltre l’uso normale può inserire due volte un testo il cui secondo segnale arriva dopo che l’app ha già dimenticato il primo.

**Incollare più righe?** indica la sessione di destinazione e avvisa che la shell potrebbe eseguire subito i comandi; non mostra il contenuto degli appunti. **Annulla** ha il focus iniziale: Invio su quel pulsante, Esc o clic fuori annullano senza inviare testo. Tab/Shift+Tab passano fra **Annulla** e **Incolla**; scegli **Incolla** per inviare una sola volta. Il dialogo trattiene il focus della tastiera; alla chiusura il focus torna al terminale. L’app conserva la destinazione originale e il testo già acquisito entro il limite di incolla configurato; dopo la conferma non rilegge gli appunti. Altri incolla e le scorciatoie di sessione vengono ignorati durante la scelta. Chiudere o terminare la sessione destinataria annulla la richiesta in attesa. La conferma non aggiunge log, copie salvate o invii remoti del testo.

Su Windows e Linux, Ctrl+C copia la selezione e la toglie, così il Ctrl+C successivo interrompe il programma. Senza selezione, Ctrl+C invia subito l'interruzione. Su macOS l'interruzione è Control+C; Command+C copia e non interrompe. La scorciatoia di copia senza selezione non viene inviata al programma.

Trascinare uno o più file nel terminale inserisce i loro percorsi, fra virgolette adatte alla shell della sessione e separati da uno spazio, con uno spazio finale. Un percorso con un a capo non viene inserito. Il testo trascinato, senza file, viene incollato come testo. L'app non apre il file trascinato al posto del terminale e non apre nuove finestre da un link.

Per le sessioni **Windows PowerShell** e **PowerShell 7**, i percorsi trascinati e quelli delle immagini incollate conservano gli apostrofi semplici e tipografici. Nella riga inserita ogni apostrofo appare raddoppiato: è la sintassi della shell, il nome originale resta invariato. Questo vale per i percorsi generati dall'app; il testo degli appunti continua a essere incollato come testo.

Per usare fish, scegli **fish** nel campo **Shell** di **Nuova sessione**. I percorsi trascinati e quelli delle immagini incollate conservano spazi, apostrofi e backslash, anche finali. Nella riga inserita puoi vedere backslash aggiunti: servono alla sintassi di fish e il nome originale resta invariato. La scelta generica **Shell di login** conserva la quotatura POSIX, anche se avvia fish; per questi percorsi seleziona esplicitamente **fish**. Se cambi shell con un comando dentro una sessione, la quotatura continua a seguire la scelta iniziale. Il testo libero degli appunti e quello trascinato non vengono quotati.

Se negli appunti c'è un'immagine e incolli, l'app la salva come PNG in una cartella sua dentro i dati utente e incolla il percorso quotato, con uno spazio finale. Il nome del file è generato dall'app. Le immagini più vecchie del tempo configurato, e quelle oltre il numero massimo, vengono eliminate. Se l'immagine non è accettabile, l'incolla usa il testo degli appunti.

Esc chiude i dialoghi; negli altri casi passa al terminale. Le scorciatoie di sessione non si applicano mentre un dialogo è aperto. I collegamenti HTTP/HTTPS cliccati nel terminale vengono aperti nel browser esterno; gli altri protocolli vengono ignorati.

### 7.1 Pagina di presentazione

La pagina statica in `docs/`, preparata per GitHub Pages, presenta l'app e collega i pacchetti e i manuali; non esegue terminali nel browser. Nella prima apertura usa italiano per una lingua preferita del browser italiana, inglese negli altri casi. **IT** e **EN** cambiano la lingua e la ricordano nel browser; un link con `?lang=it` o `?lang=en` ha precedenza sulla scelta salvata per quella visita. La lingua del sito è indipendente da quella dell'app desktop.

Il tema iniziale segue il sistema. Il comando con luna/sole passa al tema opposto e ricorda la scelta. Se lo storage del browser non è disponibile, i comandi funzionano per la visita corrente. Nella galleria, **Tema scuro**, **Tema chiaro** e **Impostazioni** cambiano l'immagine; le frecce, Home ed End funzionano quando un controllo della galleria ha il focus. **Scarica** porta ai pacchetti Windows x64 e macOS Apple Silicon arm64; confronta i file SHA-256 e leggi gli avvisi sui pacchetti non firmati. L'icona casa porta a `https://glaucosilvestri.it`. Nel piè di pagina la firma del progetto è centrata tra il nome dell'app e i link GitHub, Manuale e Licenza. Senza JavaScript la pagina resta leggibile in italiano, con i link statici, ma i selettori non funzionano. L’indirizzo pubblico è `https://planciacomandi.glaucosilvestri.it/`, confermato per M40 con DNS e HTTPS verificati. La pubblicazione iniziale di C4 usava l’indirizzo GitHub Pages; il sito resta pubblicato da `main:/docs`. Per l’anteprima locale vedi il capitolo 12.

## 8. Esempi pratici

**Due attività:** apri una sessione chiamata “Progetto” nella cartella del tuo codice e una “Controlli” nella stessa cartella. Seleziona la prima e premi l'icona **Affiancate**. Usa la prima per una CLI già installata e la seconda per i comandi di verifica del progetto. Clicca ogni volta nella tessera a cui vuoi inviare i tasti. Per mettere un'immagine in una CLI che accetta un percorso, copiala e incollala nel terminale, oppure trascinala: compare il percorso del file.

**Capire uno stato.** Apri **Dettagli dello stato** dalla scheda della sessione e confronta l’ultima valutazione con l’ultimo output. Se un programma appare ancora al lavoro, controlla se ridisegna continuamente lo schermo o lascia un indicatore di lavoro prima di regolare i tempi. Usa lo stato come stima.

**Provare gli indicatori senza AI**, da un checkout con Bash su macOS/Linux:

```bash
PLANCIA_DEMO=1 npm run dev
```

La demo apre una shell ordinaria e una con `scripts/demo-codex.sh busy`, imposta e salva il tema scuro e affianca le sessioni. Lo script simula l'attività, senza chiamate AI. In una shell Bash puoi provare anche `bash scripts/demo-codex.sh attention` o `bash scripts/demo-codex.sh idle`; Ctrl+C interrompe la simulazione. L'alias storico `MOLO_DEMO=1` resta accettato solo avviando dai sorgenti. Nei pacchetti 0.3.9 la demo è disabilitata. La demo non usa un profilo impostazioni isolato.

### 8.1 Modificare un progetto GitHub in sandbox

Dal terminale del Mac o da una sessione **Standard**, clona il progetto in una cartella ordinaria. Sostituisci `OWNER/REPOSITORY` con il percorso del tuo repository GitHub.

```bash
mkdir -p "$HOME/Progetti"
git clone https://github.com/OWNER/REPOSITORY.git "$HOME/Progetti/mio-progetto"
```

#### Senza Docker

1. Apri **Nuova sessione**. In **Profilo** scegli **Scrittura limitata al progetto**.
2. In **Cartella** seleziona `~/Progetti/mio-progetto` con **Sfoglia**. Spunta **Crea o riapri una copia indipendente su APFS quando serve**.
3. Scegli la **Shell** e premi **Apri**. La shell parte nella copia e `pwd` mostra il percorso del volume sul Mac. Puoi usare qui gli strumenti installati sul Mac.

#### Con Docker

1. Installa Docker Desktop per Apple Silicon in `/Applications/Docker.app` e avvialo. [Installazione ufficiale](https://docs.docker.com/desktop/setup/install/mac-install/)
2. In Docker Desktop apri **Settings → General**, seleziona **Apple Virtualization framework** e **gRPC FUSE**, poi premi **Apply & restart**. [Impostazioni Docker Desktop](https://docs.docker.com/desktop/settings-and-maintenance/settings/#general)
3. Dal terminale del Mac, scarica l’immagine predefinita prima di aprire la sessione protetta.

   ```bash
   docker pull --platform linux/arm64 alpine/git:2.52.0
   ```

   Se hai configurato un’altra immagine in `projectIsolation.dockerImage`, carica quella. Usa un’immagine Linux ARM64 con Git, `/bin/sh`, `awk` e `/bin/sleep`. L’unico volume dichiarabile dall’immagine è `/git`, che Plancia monta come spazio temporaneo.

4. In Plancia apri **Nuova sessione** e scegli **Ambiente isolato**. Seleziona `~/Progetti/mio-progetto`, spunta l’opzione della copia e premi **Apri**. Dentro il container `pwd` restituisce `/project`. Per usare di nuovo la stessa copia, riapri la sessione dalla cartella originale con la stessa spunta.

#### Riportare un commit nel clone originale

Nella sessione protetta crea un branch, modifica un file del progetto e fai commit. L’esempio usa `README.md`. Sostituisci nome e indirizzo di esempio con l’identità Git che vuoi usare. La configurazione locale dell’autore resta nel repository della copia anche dopo la chiusura del container.

```bash
git switch -c modifica-progetto
# Modifica README.md, poi esegui i comandi seguenti.
git add README.md
git config --local user.name "Nome Cognome"
git config --local user.email "email@example.com"
git commit -m "Aggiorna il README"
```

Lascia aperta la sessione protetta. Passa il puntatore sul percorso della sessione nella barra laterale per leggere il percorso della copia sul Mac. Da una sessione **Standard**, verifica con `git status` che il clone originale sia pronto per il cambio branch. Sostituisci il percorso di esempio con quello mostrato da Plancia e importa il commit in un nuovo branch di revisione.

```bash
COPIA="/percorso/sul/Mac/mostrato-da-Plancia"
cd "$HOME/Progetti/mio-progetto"
git fetch "$COPIA" refs/heads/modifica-progetto
git switch -c revisione-modifica-progetto FETCH_HEAD
```

Rivedi le modifiche nel clone originale. Eventuali operazioni verso GitHub si eseguono da qui, con la normale configurazione e le credenziali del Mac. Il recupero tramite Git trasferisce i commit. Per includere file non ancora committati, fai prima commit nella copia.

Se preferisci lavorare direttamente sui file del clone, clonalo nella radice di un volume APFS dedicato, per esempio `/Volumes/MioProgetto`. In **Nuova sessione** seleziona proprio quella radice con il profilo protetto che preferisci.

## 9. Risoluzione dei problemi

Dai sorgenti 0.3.9, un errore gestito durante l’avvio o il caricamento della finestra mostra un avviso nativo nella lingua delle preferenze già caricate; prima di caricarle usa l’italiano. L’avviso contiene `STARTUP_FAILED`, senza percorsi o messaggi tecnici grezzi. Chiudi l’avviso e riprova; se ricompare, segnala il codice. L’app termina con codice 1 e scrive su stderr solo metadati diagnostici consentiti. Non serve attivare la traccia di sviluppo.

| Problema | Cosa fare |
| --- | --- |
| Il browser chiede di aprire la finestra desktop | Usa Electron avviato con `npm run dev`, non la pagina Vite. |
| Il terminale non è disponibile / errore `node-pty` | Su Windows controlla che `node_modules/node-pty/prebuilds/win32-x64` o `win32-arm64` contenga `pty.node`, `conpty.node` e `conpty_console_list.node`, poi ripeti `npm ci`. Su macOS ripeti prima `npm ci` per verificare la prebuild con Electron; se serve la compilazione, prepara gli strumenti nativi e usa `npm run rebuild`. Su Linux usa `npm run rebuild`. Dopo un cambio di Electron ripeti la verifica, poi riavvia. |
| Cartella non valida | Usa **Sfoglia** e scegli una directory esistente accessibile. Un archivio `app.asar` non è una cartella di lavoro valida. |
| La cartella richiede una copia indipendente | Spunta **Crea o riapri una copia indipendente su APFS quando serve** e premi **Apri**. |
| **Ambiente isolato** chiede Docker, l’immagine o gRPC FUSE | Verifica che Docker Desktop sia in esecuzione con il motore locale Linux ARM64 e segui la [configurazione con Docker](#con-docker). |
| Il volume del progetto è in uso | Chiudi le sessioni e i programmi che lo usano, poi riprova ad aprire il progetto. |
| Una shell non compare | Installala nei percorsi rilevati o nel `PATH` dove previsto e riavvia l'app. Non c'è un campo per comandi shell arbitrari. |
| Una CLI non viene trovata | Verifica che funzioni nella shell scelta e che il profilo di login configuri il `PATH`. L'app non installa le CLI. |
| Stato inatteso | Leggi l'output reale, attiva il motivo, verifica tempi e pattern. Ridisegni continui e prompt insoliti possono produrre stime errate. |
| Avviso sui pattern personalizzati | Il rilevamento standard continua. Correggi le liste e riavvia oppure usa **Ripristina i tempi** nelle impostazioni; vedi 6.2. |
| Nessuna notifica | Controlla entrambi gli interruttori e i permessi del sistema; la sessione attiva con finestra a fuoco non notifica. Su Linux verifica il servizio notifiche. |
| La porta di sviluppo è occupata | Chiudi l'altro processo di sviluppo che usa `47231`, dopo averne verificato l'identità, poi riprova. La porta è fissa e non viene cambiata automaticamente. |
| Il JSON modificato non viene usato | Chiudi l'app, verifica sintassi e percorso, salva e riavvia. Un file invalido usa i default; una successiva modifica UI può riscriverlo. |
| Sessioni mancanti dopo il riavvio | Il ripristino delle sessioni non è implementato; aprine di nuove. |

Nelle segnalazioni condividi versione, sistema, passi e messaggi ripuliti da dati personali. Non allegare automaticamente screenshot, log completi, cronologie o impostazioni contenenti percorsi privati.

## 10. Aggiornamento e rimozione

Per aggiornare un checkout, termina le attività, esci dall'app e controlla prima eventuali modifiche locali con `git status`. Aggiorna solo alla revisione approvata dal maintainer, preservando i tuoi file; quindi esegui `npm ci`, `npm test` e `npm run build`. Riavvia con `npm run dev`. Non usare reset distruttivi per risolvere divergenze.

Per un pacchetto, usa la procedura di sostituzione/installazione della release verificata sulla stessa piattaforma e architettura. Non c'è un aggiornamento automatico gestito dall'app. Per rimuovere l'app compilata usa gli strumenti del sistema operativo; l'installer Windows è configurato per mantenere i dati utente. I dati restano nella directory mostrata dalle impostazioni: se vuoi rimuoverli, prima fai una copia delle preferenze utili e verifica il percorso. Non eliminare le cartelle di lavoro o le credenziali dei programmi avviati.

Per smettere di usare i sorgenti basta interrompere l'app; conserva il checkout se contiene modifiche o dati da tenere. La rimozione dell'app non rimuove Git, Node.js, shell o CLI installate separatamente.

## 11. Sicurezza e limiti

Dai sorgenti 0.3.7 i permessi web non necessari (per esempio posizione e fotocamera) sono negati automaticamente. Non occorre concederli per usare terminali, copia/incolla o notifiche native. Finestre o documenti estranei non possono usare il bridge privilegiato dell’app; le shell mantengono i permessi dell’utente.

I pacchetti dalla versione 0.3.8 disattivano l’esecuzione Node da riga di comando e controllano l’integrità dell’archivio interno. `pty.node` e il file `config` restano fuori da quel controllo. Senza firma, chi può modificare il binario può modificare anche il controllo. I pacchetti pubblicati 0.3.7 non lo hanno. Linux non è verificato. Il binario pubblicato accetta ancora `--remote-debugging-port` e `-pipe`: da lì si raggiunge il renderer e si può scrivere nel terminale. È un rischio residuo (I-04), non una funzione dello smoke. Lo smoke, quando usa quella porta, la vincola a `127.0.0.1`.

Plancia Comandi è un terminale locale con i tuoi permessi, senza confinamento a una workspace. Non eseguirlo con privilegi elevati e non considerare il sandbox del renderer una protezione dai comandi digitati. Le shell ereditano quasi tutto l'ambiente del processo, potenzialmente incluse variabili sensibili.

L'app non gestisce API key o un keychain e non invia autonomamente prompt a provider AI. Una CLI avviata può farlo secondo la propria configurazione e i propri consensi. Controlla autenticazione, permessi, file accessibili e destinazioni prima di darle contenuti privati. `settings.json` non deve contenere segreti.

Output e nomi delle sessioni sono in memoria, ma la shell può salvare la cronologia e i programmi possono scrivere log, file o usare la rete. Le notifiche contengono il nome della sessione; clipboard, screenshot e diagnostica possono rivelare dati. Un'immagine incollata resta in una cartella dell'app finché la pulizia non la elimina, e qualunque programma con i tuoi permessi può leggerla. L'app non garantisce la redazione automatica. Lo scrollback e il backlog hanno limiti: l’output più vecchio può andare perso. Non usarli come archivio permanente.

Il rilevamento degli stati non è un protocollo di controllo dei tool. Un TUI che ridisegna mentre aspetta può restare **Al lavoro**; un comando con una riga simile a un prompt può sembrare **In attesa** prematuramente. La UI chiede conferma solo per le chiusure che considera attive o in attesa di azione; l'uscita completa non ha quella protezione.

La finestra carica solo le pagine dell'app. Gli script di produzione arrivano dai file dell'app, non da Internet. I colori del terminale li applica xterm.js nella pagina, perché dipendono dal tema scelto. Con `npm run dev` il server di sviluppo resta su questo computer, all'indirizzo 127.0.0.1 porta 47231; la pagina aperta da sola nel browser non crea terminali.

La validazione multipiattaforma di shell, input IME, PTY, scorciatoie, notifiche, temi e installer resta da completare. Il precedente README riportava prove della demo su Linux: non costituiscono una verifica corrente su macOS o Windows. Vedi [SECURITY_MODEL.md](SECURITY_MODEL.md) per i controlli presenti e per i limiti ancora aperti, e [PLAN.md](PLAN.md) per le proposte future.

## 12. Sviluppo e distribuzione

**Release 0.3.20 pubblicata, 26 novembre 2026.** Verificati l’upgrade locale dalla 0.3.19, i pacchetti Windows e macOS ARM64 e gli SHA-256 degli allegati pubblici. Per i collegamenti fissati con il vecchio ID, vedi il capitolo 2.3. [Release e SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.20) · [Windows x64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787767504) · [macOS ARM64](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45787772253)

**Release 0.3.19 pubblicata, 25 novembre 2026.** Aggiunge identità e risorsa ICO esplicite al pulsante nella barra delle applicazioni Windows. [Release e SHA-256](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.19) sul commit `6b77a70d018eeaa59ad64ffc63f913baea5e4b37`; [Windows 45595863728](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45595863728) e [macOS ARM64 45597077290](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45597077290) riuscite. Windows: 613 test/5 saltati, PowerShell 5.1/7, sonda nativa dell’icona, installer/portatile e aggiornamento verificati. macOS: build e smoke dei DMG/ZIP reali. Portatile provato anche su Windows locale. Quattro pacchetti e due manifest riscaricati, SHA-256 e sei URL pubblici verificati; ZIP/TAR sorgenti confrontati con 224 file Git. Nessuna firma di distribuzione o notarizzazione; Linux, macOS Intel e icone di collegamenti personali già fissati non verificati. Dettagli nel [piano](PLAN.md).

**Release 0.3.18 pubblicata, 23 novembre 2026.** Fit 0.11, web-links 0.12 e React/ReactDOM 19.3.1 sono inclusi nella [release](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.18) sul commit `16d87d7c0c9944424870f572dcdc3907232483c3`, con Electron 45.4.1. Le run [Windows 45228957575](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228957575) e [macOS ARM64 45228965581](https://github.com/gloutchov/Plancia-Comandi/actions/runs/45228965581) sono riuscite; le note registrano smoke dei pacchetti, geometria del terminale e checksum verificati. Sono allegati installer/portable Windows x64, DMG/ZIP macOS ARM64 e due manifest SHA-256. Le prove sono sui runner GitHub: nessuna firma di distribuzione o notarizzazione, nessun pacchetto Linux o macOS Intel e nessuna nuova prova visiva su macchine personali. La successiva [PR #26](https://github.com/gloutchov/Plancia-Comandi/pull/26), integrata il 24 novembre, aggiorna solo la toolchain a Vitest 5.1.1; versione e pacchetti della release restano invariati. Dettagli nel [piano](PLAN.md).

Per M37, `node scripts/smoke-macos-prebuild.mjs .` copia soltanto la dipendenza terminale in una fixture isolata, riproduce l’helper 0644, esegue il postinstall reale senza compilatore e verifica un PTY Electron/Node con marcatore sintetico. Conserva le evidenze nella cartella temporanea e non usa profili o shell personali.

Dopo `npm run build`, `node scripts/smoke-multiline-paste.mjs .` verifica renderer/xterm reali con bridge e appunti sintetici esterni: conferma/annullamento, risposta immediata a Modifica, incolla nativo/contestuale/da tastiera, bracketed paste, testo trascinato, focus, IT/EN, due temi e tre dimensioni desktop. Un terzo argomento facoltativo indica `app.asar` per provare il renderer del pacchetto. Non usa shell, appunti o preferenze personali. I workflow manuali di packaging esistenti eseguono questa regressione dopo la build; gli esiti della release 0.3.18 sono documentati nella run Windows `45228957575` citata sopra.

**C33 pubblicata, 20 novembre 2026 — release 0.3.13 (M34/M35 assorbite).** Nome installato **Plancia Comandi**, ICO ufficiale Windows e lingua iniziale dal sistema, con override e preferenze conservati. Commit `6bab754c79ced9e530e73e30f8bca59fd55c4ffc`, tag annotati `milestone/C33` e `v0.3.13`, [release 0.3.13](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.13), ID `453136648`, pubblicata alle 21:17:23 (Europe/Rome). [Windows 44792620689](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44792620689): 513 test/4 saltati, PowerShell 5.1/7 e upgrade/rimozione 0.3.1 verificati. macOS ARM64: 514 test/3 saltati, otto primi avvii, upgrade e smoke finali dei pacchetti riusciti. Quattro binari senza certificato di firma e due manifest SHA-256 riscaricati e confrontati; sei URL pubblici HTTP 200, archivi sorgente identici ai 199 file Git. Branch M33 rimosso. Prova visiva nativa Windows rimandata su autorizzazione esplicita e dichiarata nelle note; Linux, macOS Intel e Gatekeeper su download in quarantena non verificati. Dettagli nel [piano](PLAN.md).

**C31 pubblicata, 20 novembre 2026 — release 0.3.12.** Barra superiore macOS trascinabile; Reload, Force Reload e DevTools rimossi dal menu; menu IT/EN aggiornati subito con le preferenze. Commit `eb038ff2fed3e02c195a6e88e83f03dc9c9f48a0`, tag annotati `milestone/C31` e `v0.3.12`, [release 0.3.12](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.12), ID `452884831`, pubblicata alle 16:56:54 (Europe/Rome). Windows [44763826255](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44763826255): 491 test/4 saltati, PowerShell 5.1/7, 194 scenari terminali e otto chrome; scompattato, portable e installato verificati. macOS: 492 test/3 saltati, otto scenari ASAR, smoke completi, fuse, errori di avvio, ZIP/DMG fuori dal checkout e SHA-256. Quattro binari non firmati e due manifest scaricati e confrontati con i locali; dopo pubblicazione ID, dimensioni e digest invariati, sei URL pubblici HTTP 200. ZIP/TAR sorgenti coincidono con i 191 file Git. Branch M31 rimosso localmente e sul remoto. Ripristini nativi macOS e monitor esterni non verificati separatamente; Windows provato sul runner, macOS Intel/Linux e Gatekeeper su download in quarantena non verificati. Dettagli nel [piano](PLAN.md).

**C29 pubblicata, 20 novembre 2026 — release 0.3.11, M30 assorbita.** Scorrimento e area utile del terminale corretti; selezionare un riquadro visibile conserva posizione, dimensioni e titolo, con bordo attivo interno di 2 px. Commit `023b93414489bd2facdb124d56617ee0faf0600a`, [Windows 44728165795](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44728165795) riuscita: 474 test/4 POSIX saltati, PowerShell 5.1/7, 194 controlli del renderer, fuse e smoke di scompattato/portable/app installata. macOS ARM64: suite locale 475/3 saltati, 194 controlli sui sorgenti e 194 sull’ASAR, build e smoke nativi dei DMG/ZIP finali. Tag annotati `milestone/C29` e `v0.3.11`, main remoto e [release 0.3.11](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.11) verificati. Quattro pacchetti senza firma con certificato e due manifest SHA-256 riscaricati e confrontati con i digest; sei link pubblici HTTP 200. ZIP/TAR sorgenti corrispondono ai 187 file Git del tag. Branch M29 rimosso localmente e sul remoto. Windows verificato sul runner; prove fisiche mouse/trackpad, Codex CLI reale, Linux, macOS Intel e Gatekeeper su download in quarantena non documentati separatamente. Dettagli e limiti nel [piano](PLAN.md).

**C28 pubblicata, 19 novembre 2026 — release 0.3.10.** Cambio sessione e vista conservano lo stesso terminale, con snapshot e output concorrente ordinati. Commit `593394a79aadd0e5e33a9acc25962a99f421fc72`, [Windows 44544442665](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544442665) e [macOS ARM64 44544449320](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44544449320) verificati. Windows: 474 test riusciti/4 POSIX saltati, PowerShell 5.1/7 e scompattato/portable/app installata; macOS: build e smoke nativi di scompattato/DMG/ZIP. Portable finale provato anche su Windows locale con profilo sintetico. Quattro pacchetti non firmati e due manifest SHA-256 nella [release pubblicata](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.10), riscaricati e confrontati con i digest verificati. Verifiche e limiti nel [piano](PLAN.md).

**C18 pubblicata, 18 novembre 2026 — release 0.3.9.** Il commit `f505304b1a5481cc027fe98f47c78d0069124fbf` è verificato dalle run [Windows 44317474733](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44317474733) e [macOS ARM64 44317480834](https://github.com/gloutchov/Plancia-Comandi/actions/runs/44317480834). Windows: 470 test riusciti/4 saltati, PowerShell 5.1/7, installer, portable e app installata; macOS: build e smoke nativi di scompattato, DMG e ZIP. Le sonde di errore sono 12 su Windows e 3 su macOS, tutte con uscita 1; la chiamata del dialogo è intercettata, senza controllo visivo. I pacchetti non firmati e i due manifest sono nella [release pubblicata](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.9).

**C9 completata, 16 novembre 2026 — release 0.3.7.** I 16 canali in ingresso accettano solo la finestra dell’app, il suo frame principale e l’URL esatto del documento previsto; frame mancanti, eliminati o estranei e payload non validi sono rifiutati. I permessi Chromium sono negati sia nei controlli sia nelle richieste; copia/incolla e notifiche native continuano attraverso il main. Suite macOS: 378 test riusciti, 2 PowerShell nativi saltati; build riuscita. ZIP estratto e DMG ARM64 in sola lettura: ispezione e smoke reali con profili isolati prima del main, IPC negativi, CSP, navigazione/popup e permessi negati. La [run Windows 43823173153](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43823173153) sul commit `3c3fb5efef8053df0514b44ef32f85ee723b0077` è verde, portable e app installata compresi. C9 è pubblicata nella [release 0.3.7](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.7). Dettagli nel [piano](PLAN.md).

**C8 completata, 15 novembre 2026 — release 0.3.6.** Preferenze salvate con sostituzione atomica e recupero in `.bak`; lettura bloccata o salvataggio fallito lasciano le modifiche utilizzabili solo per la sessione, con avvisi IT/EN. La diagnostica locale conserva solo eventi e codici/operazioni ammessi, senza messaggi grezzi, stack, percorsi o contenuti. Suite macOS: 340 test riusciti, 2 PowerShell nativi saltati. La [run Windows 43739270116](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43739270116) ha superato 339 test, con 3 casi POSIX saltati e 46 confronti per ciascun motore PowerShell 5.1/7; ispezione e smoke scompattato/portable/installato riusciti, inclusi guasto e recupero delle preferenze. DMG/ZIP ARM64 finali ispezionati e provati con profili isolati prima del main, due lingue, due temi e avvii corrotti/eccessivi/bloccati. [Release 0.3.6](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.6), quattro pacchetti e due manifest SHA-256 pubblicati e riscaricati, byte e digest verificati; sorgenti ZIP/TAR identici ai 132 file del commit. Main, checkpoint `milestone/C8` e tag `v0.3.6` verificati su `7e8b91e71b7391fde256f3a2b6af5b7fde40284a`; branch milestone rimosso. Esiti e limiti nel [piano](PLAN.md).

**C7 completata, 15 novembre 2026 — release 0.3.5.** I pattern personalizzati vengono esaminati in un worker cancellabile, con un budget di tempo. Un pattern non valido viene ignorato; dopo timeout o indisponibilità le tre liste personalizzate sono sospese e prosegue il rilevamento standard, con avviso IT/EN. Per svuotare le liste usa **Impostazioni → Ripristina i tempi**. Suite macOS: 292 test riusciti, 2 PowerShell nativi saltati; [Windows 43726467574](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43726467574): 294 test riusciti senza salti, inclusi i confronti PowerShell 5.1/7, e smoke scompattato/portable/installato. DMG/ZIP ARM64 finali ispezionati e provati con profili isolati, IT/EN, entrambi i temi, fallback e ripristino. [Release 0.3.5](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.5), quattro pacchetti e due manifest SHA-256 pubblicati e riscaricati: byte e digest verificati. Checkpoint `milestone/C7` e tag `v0.3.5` sul commit `641e129e76afe0cf0f6638ae456c70908a35bf95`; dettagli e limiti nel [piano](PLAN.md).

**C6 completata, 15 novembre 2026.** Vitest 5.1.0 sostituisce 3.2.4; electron-builder resta 26.18.0. L’override minimatch 11.0.1 è limitato alle precedenti versioni vulnerabili 7–11.0.0. Audit completo da 9 segnalazioni a zero, produzione sempre a zero; dipendenze runtime e bundle applicativi invariati. Versione 0.3.4 invariata, checkpoint `milestone/C6` pubblicato, nessuna nuova release. La [run Windows 43714263852](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43714263852) ha superato tutti i 282 test, inclusi 46 casi per ciascun motore PowerShell, build, ispezione e smoke scompattato/portable/installato; artifact scaricati e SHA-256 verificati. Su macOS: 280 test riusciti, 2 PowerShell nativi saltati, ispezione e smoke DMG/ZIP ARM64 con profili isolati. La landing con le shell, compresa fish, è pubblicata e verificata. Esiti e limiti nel [piano](PLAN.md) e nel [modello di sicurezza](SECURITY_MODEL.md).

C14, 15 novembre 2026: 274 test locali riusciti e 2 PowerShell nativi saltati su macOS; 17 confronti fish 4.9.3 riusciti. La [run Windows 43697244486](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43697244486) ha superato 46 casi per ciascuno dei motori PowerShell 5.1.26100.33648 e 7.6.9 e verificato app scompattata, portable e installata. DMG montato in sola lettura e ZIP macOS ARM64 estratto sono stati ispezionati e provati fuori dal checkout, con profili isolati prima del main. Tutti i sei allegati sono stati riscaricati e confrontati con SHA-256 e digest GitHub; gli archivi sorgente ZIP/TAR coincidono con i 118 file del commit rilasciato. Non è una prova personale su PC Windows, Linux, macOS Intel o Gatekeeper su download in quarantena.

C5, 14 novembre 2026: 149 test, build e controlli documentali riusciti. La [run Windows 43590402389](https://github.com/gloutchov/Plancia-Comandi/actions/runs/43590402389) ha verificato cartella scompattata, portable e app installata; i pacchetti macOS definitivi sono stati ispezionati e provati da ZIP estratto e DMG montato in sola lettura, fuori dal checkout e con preferenze isolate. I sei allegati della release sono stati riscaricati e verificati tramite SHA-256. La verifica Windows è sul runner GitHub; non attesta una prova personale su PC Windows o Gatekeeper su download in quarantena.

```bash
npm test
npm run build
```

`npm test` esegue Vitest, inclusi worker Node reali per i pattern personalizzati; non avvia Electron o shell personali. I confronti PowerShell nativi, quando abilitati, usano solo fixture e profili temporanei. `npm run build` esegue il controllo TypeScript e genera `dist/` e `dist-electron/`. Non sono presenti comandi dedicati lint, typecheck o e2e. Il workflow GitHub Actions `package-windows.yml` è solo manuale e non pubblica la release. Entrambi i workflow di packaging richiedono ogni volta lo SHA completo del commit approvato e la versione attesa, senza un default di release; Windows usa `windows-2025`, macOS conserva `macos-15`. Push e pull request non li avviano. È predisposto per usare Node.js 24, costruire il commit indicato da `source_sha` e controllare sul runner l’eseguibile estratto, il portabile e l’installazione silenziosa. Lo step di packaging esegue `node ../tooling/scripts/package-windows.mjs`: le opzioni restano un oggetto JavaScript e PowerShell non riceve `-c.*` né `--config.*`. La run `43086813880` si è fermata perché quegli argomenti venivano spezzati; la run `43096382710` non è partita (`startup_failure`). Il pacchetto Windows della release [v0.3.0](https://github.com/gloutchov/Plancia-Comandi/releases/tag/v0.3.0) viene dalla run `43226304320`: il workflow ha verificato l'eseguibile scompattato, il portable e l'app installata. Non è registrata una prova personale su un PC Windows. Il workflow `package-macos.yml` è solo manuale, sul runner `macos-15`, e non notarizza. La run `43257940568` ha prodotto il DMG e lo ZIP Apple Silicon. Su macOS smoke e ispezione sono stati eseguiti sull'app scompattata, non sul DMG o sullo ZIP. Su macOS `npm ci` esegue il postinstall, come nel capitolo Installazione. Il debito tecnico dei controlli è in [PLAN.md](PLAN.md). `npm run preview` mostra soltanto il renderer, non sostituisce la finestra desktop.

Per il packaging, dopo le verifiche, usa sul sistema interessato `npm run dist:mac`, `npm run dist:win` oppure `npm run dist:linux`; `npm run dist` seleziona la piattaforma corrente. I file in `release/` iniziano con `PlanciaComandi`. Su Windows l’identificativo dei pacchetti è `it.plancia.comandi.Desktop`, con GUID NSIS storico. Le altre piattaforme usano `it.plancia.comandi`. L’eseguibile Windows/macOS è **Plancia Comandi**, su Linux `plancia-comandi`. `node-pty` e `@xterm/headless` sono estratti dall'ASAR per il runtime. Linux usa `build/icon.png`; Windows usa l’ICO ufficiale, copiato anche in `resources/icon.ico` per la finestra e il pulsante della barra delle applicazioni; macOS usa `build/icon.icns`. Su Linux non è stata testata di persona.

Prima di distribuire occorre provare il pacchetto fuori dal checkout, controllare che non includa dati privati e generare SHA-256 per ogni artifact, per esempio `shasum -a 256 <artifact>` su macOS, `sha256sum <artifact>` su Linux o `Get-FileHash <artifact> -Algorithm SHA256` in PowerShell, sostituendo `<artifact>` con il percorso reale. Firma e notarizzazione richiedono un processo esplicito, non sono un passo implicito di questi comandi.

Dai sorgenti 0.3.9 le variabili seguenti sono efficaci solo fuori dal pacchetto (`app.isPackaged` falso). Nei pacchetti DevTools è disabilitato anche dal menu e le variabili sono ignorate senza creare cartelle. `PLANCIA_DIAG_STARTUP=1` e `PLANCIA_DIAG_DIR` abilitano la traccia solo in sviluppo; non sono un modo per diagnosticare un pacchetto distribuito. Variabili riservate allo sviluppo: `PLANCIA_DEVTOOLS=1` apre DevTools; in modalità demo `PLANCIA_SHOT_DIR` abilita la scrittura di screenshot e `PLANCIA_SHOT_EXIT=1` esce dopo la cattura. Esistono gli alias storici `MOLO_DEVTOOLS`, `MOLO_SHOT_DIR`, `MOLO_SHOT_EXIT`. Gli screenshot includono ciò che è visibile e il percorso di output non è confinato: usare solo cartelle di test autorizzate e terminali senza dati privati. La cattura cambia anche il tema salvato.

Lo smoke imposta HOME, appData, userData e sessionData prima del main mediante debugger su loopback; non usa profili personali, credenziali o appunti reali. Da 0.3.7 aggiunge i negativi IPC/CSP e i permessi. Per provare entrambi i formati macOS, dopo build e packaging: `node scripts/smoke-macos-formats.mjs release . 0.5.1`. Estrae lo ZIP, monta il DMG in sola lettura, ispeziona e avvia entrambi fuori dal checkout, poi smonta il volume. I temporanei restano per il controllo. Il workflow Windows esistente esegue lo stesso smoke su scompattato, portable e installato; quello macOS manuale include ora DMG e ZIP, senza avvio remoto quando i controlli locali sono equivalenti.

Su Windows la chiusura di un terminale esegue `taskkill /T /F` sull'albero della shell e poi chiude il PTY con `conpty.dll` e `OpenConsole.exe` fuori dall'asar. L'ispezione confronta lo SHA-256 di quei due file con la prebuild del checkout. Per controllare una build già generata, usa `node scripts/inspect-package.mjs <directory-resources> <checkout-compilato> <versione>` e, con Node.js 24, `node scripts/smoke-package.mjs <eseguibile> <versione> release` sul binario con i fuse accesi. Il percorso `full`, con `--inspect-brk`, resta sul gemello copiato prima del flip. Lo smoke va eseguito sul sistema di destinazione: crea preferenze e shell temporanee, verifica bridge, PTY, viste, lingue e temi e termina i processi di prova. Non usa una CLI AI o gli appunti reali. I temporanei locali sono conservati fino alla conferma di pulizia. Non configura firma o notarizzazione. Regole di revisione e distribuzione in [AGENTS.md](AGENTS.md); struttura in [MAP.md](MAP.md); licenza in [LICENSE](LICENSE).

Anteprima della landing dal checkout: `npm run check:site`, poi `npm run preview:site` e apri `http://127.0.0.1:4174/Plancia-Comandi/`. Arresta il server con Ctrl+C. Non è necessario avviare Electron.

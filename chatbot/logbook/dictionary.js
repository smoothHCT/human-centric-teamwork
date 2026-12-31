// The commands a beginner meets, explained by hand. What stands here is shown
// without any mark; everything else is the model's guess and says so. So add
// only what has been checked against the tool's own manual.
//
//   g      group (GROUPS)
//   what   one sentence
//   flags  option → meaning
//   sub    first word after the command → meaning ("apt install")
// How a line without a prompt is told from a sentence (commands.js):
//   bare   may stand alone
//   plain  may stand with one plain word ("cd Downloads")
//   word   is also an ordinary word
//   mention  counts when a text only names it; 'any': also with a capital
// How options are read:
//   whole  a single dash begins one option ("-name"), not several letters
//   takes  letters whose option takes a value
//   val    whole options that take a value
//   win    a Windows command (its options begin with "/", case does not matter)

export const GROUPS = [
  ['files', 'Dateien und Ordner'],
  ['read', 'Lesen und Suchen'],
  ['rights', 'Rechte und Benutzer'],
  ['system', 'System und Programme'],
  ['net', 'Netzwerk'],
  ['recon', 'Erkunden und Prüfen'],
  ['connect', 'Verbinden und Übertragen'],
  ['data', 'Packen und Entschlüsseln'],
  ['shell', 'Zeichen in der Shell'],
  ['windows', 'Windows'],
  ['other', 'Noch nicht einsortiert'],
];

export const COMMANDS = {
  // ------------------------------------------------------- files and folders
  ls: {
    g: 'files', what: 'Zeigt, was in einem Ordner liegt.', bare: true,
    flags: {
      '-l': 'ausführliche Liste mit Rechten, Besitzer, Größe und Datum',
      '-a': 'auch versteckte Dateien zeigen (Namen, die mit . beginnen)',
      '-A': 'auch versteckte Dateien, aber ohne „.“ und „..“',
      '-h': 'Größen lesbar anzeigen (K, M, G), zusammen mit -l',
      '-R': 'auch alle Unterordner auflisten',
      '-t': 'nach Änderungszeit sortieren, Neuestes zuerst',
      '-r': 'Reihenfolge umdrehen',
      '-S': 'nach Größe sortieren, Größtes zuerst',
      '-1': 'ein Name pro Zeile',
      '-d': 'den Ordner selbst zeigen, nicht seinen Inhalt',
    },
  },
  cd: { g: 'files', what: 'Wechselt in einen anderen Ordner. „..“ geht eine Ebene höher, „~“ ist dein eigener Ordner.', bare: true, plain: true, flags: {} },
  pwd: { g: 'files', what: 'Zeigt, in welchem Ordner du gerade bist.', bare: true, mention: true, flags: {} },
  mkdir: {
    g: 'files', what: 'Legt einen neuen Ordner an.', plain: true, mention: true, takes: 'm',
    flags: { '-p': 'auch fehlende Ordner darüber anlegen', '-m': 'gleich die Rechte festlegen', '-v': 'melden, was angelegt wird' },
  },
  rmdir: { g: 'files', what: 'Löscht einen leeren Ordner.', plain: true, mention: true, win: true, flags: { '-p': 'auch leer gewordene Ordner darüber löschen', '/s': 'Windows: mit allem, was darin ist' } },
  touch: { g: 'files', what: 'Legt eine leere Datei an (oder erneuert ihr Änderungsdatum).', word: true, plain: true, flags: {} },
  cp: {
    g: 'files', what: 'Kopiert Dateien oder Ordner.',
    flags: { '-r': 'Ordner mit ganzem Inhalt kopieren', '-R': 'Ordner mit ganzem Inhalt kopieren', '-a': 'alles mit Rechten und Datum erhalten', '-p': 'Rechte und Datum erhalten', '-i': 'vor dem Überschreiben fragen', '-v': 'melden, was kopiert wird' },
  },
  mv: {
    g: 'files', what: 'Verschiebt eine Datei oder benennt sie um.',
    flags: { '-i': 'vor dem Überschreiben fragen', '-n': 'nichts überschreiben', '-f': 'ohne Nachfrage überschreiben', '-v': 'melden, was verschoben wird' },
  },
  rm: {
    g: 'files', what: 'Löscht Dateien. Es gibt keinen Papierkorb.', plain: true, mention: true,
    flags: { '-r': 'Ordner mit allem darin löschen', '-R': 'Ordner mit allem darin löschen', '-f': 'ohne Nachfrage löschen (Vorsicht)', '-i': 'vor jedem Löschen fragen', '-v': 'melden, was gelöscht wird' },
  },
  nano: { g: 'files', what: 'Ein einfacher Texteditor im Terminal. Speichern: Strg+O, beenden: Strg+X.', plain: true, mention: true, flags: {} },
  vim: { g: 'files', what: 'Ein Texteditor im Terminal. Speichern und beenden: Esc, dann :wq und Enter.', plain: true, mention: true, flags: {} },

  // ------------------------------------------------------- read and search
  cat: {
    g: 'read', what: 'Gibt den Inhalt einer Datei im Terminal aus.', word: true,
    flags: { '-n': 'Zeilen nummerieren', '-A': 'auch unsichtbare Zeichen zeigen' },
  },
  less: { g: 'read', what: 'Zeigt eine Datei seitenweise. Mit q beenden.', word: true, flags: { '-N': 'Zeilen nummerieren' } },
  more: { g: 'read', what: 'Zeigt eine Datei seitenweise. Mit q beenden.', word: true, flags: {} },
  head: {
    g: 'read', what: 'Zeigt den Anfang einer Datei (ohne Angabe 10 Zeilen).', word: true, takes: 'nc',
    patterns: [[/^-\d+$/, '-<Zahl>']],
    flags: { '-n': 'wie viele Zeilen', '-c': 'wie viele Bytes', '-<Zahl>': 'so viele Zeilen' },
  },
  tail: {
    g: 'read', what: 'Zeigt das Ende einer Datei (ohne Angabe 10 Zeilen).', word: true, takes: 'nc',
    patterns: [[/^-\d+$/, '-<Zahl>']],
    flags: { '-n': 'wie viele Zeilen', '-f': 'weiter mitlesen, was neu dazukommt', '-c': 'wie viele Bytes', '-<Zahl>': 'so viele Zeilen' },
  },
  find: {
    g: 'read', what: 'Sucht Dateien und Ordner, nach Name, Art, Besitzer oder Rechten.', word: true, whole: true,
    val: ['-name', '-iname', '-type', '-user', '-group', '-perm', '-size', '-mtime', '-mmin', '-newer', '-maxdepth', '-path'],
    flags: {
      '-name': 'nach dem Namen suchen (* steht für beliebig viele Zeichen)',
      '-iname': 'nach dem Namen suchen, Groß- und Kleinschreibung egal',
      '-type': 'Art: f für Datei, d für Ordner',
      '-user': 'nur, was diesem Benutzer gehört',
      '-group': 'nur, was dieser Gruppe gehört',
      '-perm': 'nach Rechten suchen; -4000 findet Dateien mit SUID-Bit',
      '-size': 'nach Größe, zum Beispiel +10M für größer als 10 MB',
      '-mtime': 'vor wie vielen Tagen der Inhalt geändert wurde',
      '-mmin': 'vor wie vielen Minuten der Inhalt geändert wurde',
      '-newer': 'neuer als die angegebene Datei',
      '-maxdepth': 'wie tief in Unterordner gesucht wird',
      '-path': 'nach dem ganzen Pfad suchen',
      '-readable': 'nur, was du lesen darfst',
      '-writable': 'nur, was du ändern darfst',
      '-executable': 'nur, was du ausführen darfst',
      '-exec': 'für jeden Treffer einen Befehl ausführen ({} ist der Treffer)',
      '-ls': 'Treffer ausführlich anzeigen',
    },
  },
  grep: {
    g: 'read', what: 'Sucht in Dateien oder in der Ausgabe nach Zeilen mit einem bestimmten Text.', mention: true, takes: 'eABCm',
    flags: {
      '-i': 'Groß- und Kleinschreibung egal',
      '-r': 'alle Dateien im Ordner und darunter durchsuchen',
      '-R': 'wie -r, folgt dabei auch Verknüpfungen',
      '-n': 'Zeilennummer mit anzeigen',
      '-v': 'umgekehrt: Zeilen ohne den Text zeigen',
      '-l': 'nur die Namen der Dateien mit Treffer',
      '-c': 'Trefferzeilen nur zählen',
      '-w': 'nur ganze Wörter',
      '-o': 'nur die gefundene Stelle ausgeben, nicht die ganze Zeile',
      '-E': 'erweiterte Suchmuster (reguläre Ausdrücke)',
      '-P': 'Suchmuster wie in Perl',
      '-e': 'das Suchmuster angeben',
      '-a': 'auch Binärdateien wie Text lesen',
      '-h': 'ohne Dateinamen ausgeben',
      '-A': 'so viele Zeilen danach mit zeigen',
      '-B': 'so viele Zeilen davor mit zeigen',
      '-C': 'so viele Zeilen davor und danach mit zeigen',
      '-m': 'nach so vielen Treffern aufhören',
    },
  },
  file: { g: 'read', what: 'Sagt, was für eine Art Datei etwas ist (Text, Bild, Programm …).', word: true, flags: {} },
  strings: { g: 'read', what: 'Zeigt den lesbaren Text, der in einer Datei steckt, auch in Programmen.', word: true, takes: 'n', flags: { '-n': 'Mindestlänge der Zeichenfolge' } },
  wc: { g: 'read', what: 'Zählt Zeilen, Wörter und Zeichen.', flags: { '-l': 'nur Zeilen zählen', '-w': 'nur Wörter zählen', '-c': 'Bytes zählen', '-m': 'Zeichen zählen' } },
  sort: { g: 'read', what: 'Sortiert Zeilen.', word: true, flags: { '-n': 'als Zahlen sortieren', '-r': 'umgekehrt', '-u': 'Doppeltes nur einmal' } },
  uniq: { g: 'read', what: 'Fasst gleiche Zeilen zusammen, die direkt untereinander stehen (darum meist nach sort).', mention: true, flags: { '-c': 'zählen, wie oft jede Zeile vorkommt', '-d': 'nur doppelte Zeilen', '-u': 'nur einmalige Zeilen' } },
  cut: { g: 'read', what: 'Schneidet aus jeder Zeile einen Teil heraus.', word: true, takes: 'dfc', flags: { '-d': 'Trennzeichen', '-f': 'welche Spalte', '-c': 'welche Zeichen' } },
  awk: { g: 'read', what: 'Werkzeug, das Zeilen in Spalten zerlegt und verarbeitet ($1 ist die erste Spalte).', mention: true, takes: 'F', flags: { '-F': 'Trennzeichen zwischen den Spalten' } },
  sed: { g: 'read', what: 'Ändert Text zeilenweise, meist um etwas zu ersetzen.', flags: { '-i': 'die Datei selbst ändern', '-n': 'nur ausgeben, was verlangt wird', '-e': 'eine Anweisung angeben' } },
  echo: { g: 'read', what: 'Gibt einen Text aus.', word: true, flags: { '-n': 'ohne Zeilenumbruch am Ende', '-e': 'Zeichen wie \\n auswerten' } },
  xxd: { g: 'read', what: 'Zeigt eine Datei als Hexadezimalzahlen.', mention: true, whole: true, flags: { '-r': 'Hexadezimal wieder zurückverwandeln', '-p': 'nur die reinen Hexzahlen' } },
  exiftool: { g: 'read', what: 'Zeigt versteckte Angaben in Fotos und Dokumenten (Metadaten).', mention: 'any', whole: true, flags: {} },
  binwalk: { g: 'read', what: 'Sucht nach Dateien, die in einer anderen Datei versteckt sind.', mention: 'any', flags: { '-e': 'Gefundenes herausholen' } },
  steghide: {
    g: 'read', what: 'Versteckt Daten in Bildern oder Tondateien und holt sie wieder heraus.', mention: 'any', whole: true, val: ['-sf', '-p', '-cf', '-ef'],
    sub: { extract: 'Verstecktes herausholen', embed: 'etwas verstecken', info: 'prüfen, ob etwas versteckt ist' },
    flags: { '-sf': 'die Datei, in der etwas versteckt ist', '-p': 'das Passwort' },
  },

  // ------------------------------------------------------- rights and users
  chmod: {
    g: 'rights', what: 'Ändert die Rechte einer Datei: wer lesen (r), schreiben (w) und ausführen (x) darf.', mention: true, plain: true,
    flags: { '-R': 'auch alles im Ordner ändern', '-v': 'melden, was geändert wird' },
  },
  chown: { g: 'rights', what: 'Ändert, wem eine Datei gehört.', mention: true, flags: { '-R': 'auch alles im Ordner ändern', '-v': 'melden, was geändert wird' } },
  chgrp: { g: 'rights', what: 'Ändert die Gruppe einer Datei.', mention: true, flags: { '-R': 'auch alles im Ordner ändern' } },
  sudo: {
    g: 'rights', what: 'Führt einen Befehl mit den Rechten eines anderen Benutzers aus, ohne Angabe als root (Verwalter).', mention: true, takes: 'ugp',
    flags: { '-l': 'zeigt, was du mit sudo ausführen darfst', '-u': 'als dieser Benutzer', '-g': 'mit dieser Gruppe', '-i': 'als root anmelden (neue Anmelde-Shell)', '-s': 'eine Shell mit den neuen Rechten starten', '-k': 'gemerktes Passwort vergessen' },
  },
  su: { g: 'rights', what: 'Wechselt zu einem anderen Benutzer, ohne Angabe zu root.', bare: true, plain: true, flags: { '-': 'wie bei einer neuen Anmeldung', '-l': 'wie bei einer neuen Anmeldung', '-c': 'nur diesen Befehl ausführen' } },
  whoami: { g: 'rights', what: 'Zeigt, als welcher Benutzer du gerade arbeitest.', bare: true, mention: true, win: true, flags: { '/priv': 'Windows: deine Sonderrechte', '/groups': 'Windows: deine Gruppen', '/all': 'Windows: alles über dein Konto' } },
  id: { g: 'rights', what: 'Zeigt deine Benutzernummer und deine Gruppen.', bare: true, word: true, flags: { '-u': 'nur die Benutzernummer', '-g': 'nur die Gruppennummer', '-n': 'Namen statt Nummern' } },
  groups: { g: 'rights', what: 'Zeigt, in welchen Gruppen ein Benutzer ist.', bare: true, word: true, flags: {} },
  passwd: { g: 'rights', what: 'Ändert das Passwort eines Benutzers.', bare: true, plain: true, flags: { '-l': 'Konto sperren', '-u': 'Konto entsperren' } },
  useradd: { g: 'rights', what: 'Legt einen neuen Benutzer an.', plain: true, mention: true, takes: 'sdGgu', flags: { '-m': 'den eigenen Ordner mit anlegen', '-s': 'die Shell des Benutzers', '-G': 'weitere Gruppen' } },
  adduser: { g: 'rights', what: 'Legt einen neuen Benutzer an und fragt das Nötige ab.', plain: true, mention: true, flags: {} },
  usermod: { g: 'rights', what: 'Ändert einen Benutzer, etwa seine Gruppen.', mention: true, takes: 'Ggsd', flags: { '-a': 'hinzufügen statt ersetzen (mit -G)', '-G': 'weitere Gruppen', '-s': 'die Shell ändern' } },
  getcap: { g: 'rights', what: 'Zeigt Sonderrechte (Capabilities), die einzelne Programme haben.', mention: true, flags: { '-r': 'auch Unterordner durchsuchen' } },

  // ------------------------------------------------------ system, programs
  uname: { g: 'system', what: 'Zeigt Angaben zum System.', bare: true, mention: true, flags: { '-a': 'alles auf einmal', '-r': 'die Version des Kernels', '-n': 'der Name des Rechners', '-m': 'die Bauart des Prozessors' } },
  hostname: { g: 'system', what: 'Zeigt den Namen des Rechners.', bare: true, win: true, flags: { '-I': 'die IP-Adressen des Rechners' } },
  history: { g: 'system', what: 'Zeigt die zuletzt eingegebenen Befehle.', bare: true, word: true, flags: {} },
  clear: { g: 'system', what: 'Leert das Terminalfenster.', bare: true, word: true, flags: {} },
  exit: { g: 'system', what: 'Beendet die Shell oder die Verbindung.', bare: true, word: true, flags: {} },
  man: { g: 'system', what: 'Zeigt die Anleitung zu einem Befehl. Mit q beenden.', word: true, flags: { '-k': 'in den Anleitungen nach einem Wort suchen' } },
  which: { g: 'system', what: 'Zeigt, wo das Programm zu einem Befehl liegt.', word: true, flags: { '-a': 'alle Fundorte' } },
  whereis: { g: 'system', what: 'Sucht Programm, Quelltext und Anleitung zu einem Befehl.', plain: true, mention: true, flags: {} },
  locate: { g: 'system', what: 'Sucht Dateien sehr schnell in einem vorbereiteten Verzeichnis (auffrischen mit updatedb).', word: true, plain: true, flags: { '-i': 'Groß- und Kleinschreibung egal' } },
  env: { g: 'system', what: 'Zeigt die Umgebungsvariablen.', bare: true, word: true, flags: {} },
  export: { g: 'system', what: 'Setzt eine Variable, die auch gestartete Programme sehen.', word: true, flags: {} },
  ps: {
    g: 'system', what: 'Listet laufende Prozesse auf.', bare: true,
    flags: { aux: 'alle Prozesse aller Benutzer, mit Besitzer und Auslastung', '-e': 'alle Prozesse', '-f': 'ausführlich', '-u': 'Prozesse eines Benutzers' },
  },
  top: { g: 'system', what: 'Zeigt laufend, welche Prozesse wie viel leisten. Mit q beenden.', bare: true, word: true, flags: {} },
  kill: {
    g: 'system', what: 'Schickt einem Prozess ein Signal, meist um ihn zu beenden.', word: true,
    patterns: [[/^-(9|KILL|SIGKILL)$/, '-9'], [/^-(15|TERM|SIGTERM)$/, '-15']], flags: { '-9': 'sofort und hart beenden', '-15': 'höflich beenden (der Normalfall)' },
  },
  systemctl: { g: 'system', what: 'Steuert Dienste, also Programme, die im Hintergrund laufen.', mention: true, flags: {}, sub: { start: 'Dienst starten', stop: 'Dienst anhalten', restart: 'Dienst neu starten', status: 'zeigen, ob er läuft', enable: 'beim Hochfahren mit starten', disable: 'nicht mehr beim Hochfahren starten' } },
  service: { g: 'system', what: 'Startet oder stoppt einen Dienst (ältere Schreibweise).', word: true, flags: {} },
  apt: { g: 'system', what: 'Installiert und aktualisiert Programme (Debian, Ubuntu, Kali).', flags: { '-y': 'alle Rückfragen mit Ja beantworten' }, sub: { install: 'Programm installieren', remove: 'Programm entfernen', update: 'die Paketlisten auffrischen', upgrade: 'installierte Programme erneuern', search: 'nach Programmen suchen' } },
  crontab: { g: 'system', what: 'Verwaltet Aufgaben, die zu festen Zeiten von selbst laufen.', mention: true, takes: 'u', flags: { '-l': 'die Aufgaben anzeigen', '-e': 'die Aufgaben bearbeiten', '-r': 'alle Aufgaben löschen', '-u': 'für diesen Benutzer' } },
  df: { g: 'system', what: 'Zeigt, wie viel Platz auf den Laufwerken frei ist.', bare: true, flags: { '-h': 'Größen lesbar (K, M, G)' } },
  du: { g: 'system', what: 'Zeigt, wie viel Platz Ordner und Dateien belegen.', flags: { '-h': 'Größen lesbar (K, M, G)', '-s': 'nur die Summe' } },
  mount: { g: 'system', what: 'Bindet ein Laufwerk in den Ordnerbaum ein.', bare: true, word: true, takes: 'to', flags: { '-t': 'Art des Dateisystems', '-o': 'weitere Einstellungen' } },
  python3: {
    g: 'system', what: 'Führt Python-Programme aus.', mention: 'any', takes: 'mc',
    flags: { '-m http.server': 'startet einen kleinen Webserver, der den aktuellen Ordner anbietet', '-m': 'ein Python-Modul ausführen', '-c': 'den Code direkt dahinter ausführen' },
  },
  bash: { g: 'system', what: 'Eine Shell: das Programm, das deine Befehle ausführt.', word: true, takes: 'c', flags: { '-i': 'interaktiv (mit Eingabe)', '-c': 'diesen Befehl ausführen', '-p': 'die erhöhten Rechte behalten (zum Beispiel bei SUID)' } },
  sh: { g: 'system', what: 'Eine einfache Shell.', takes: 'c', flags: { '-i': 'interaktiv (mit Eingabe)', '-c': 'diesen Befehl ausführen' } },

  // --------------------------------------------------------------- network
  ip: { g: 'net', what: 'Zeigt und ändert Netzwerk-Einstellungen unter Linux.', flags: {}, sub: { a: 'IP-Adressen der Netzwerkkarten zeigen', addr: 'IP-Adressen zeigen', address: 'IP-Adressen zeigen', r: 'Routen zeigen (wohin Pakete gehen)', route: 'Routen zeigen', link: 'Netzwerkkarten zeigen', neigh: 'bekannte Nachbarn im Netz zeigen' } },
  ifconfig: { g: 'net', what: 'Zeigt die Netzwerkkarten mit ihren IP-Adressen (ältere Art, neu: ip a).', bare: true, mention: true, flags: { '-a': 'auch abgeschaltete Karten' } },
  ping: {
    g: 'net', what: 'Prüft, ob ein Rechner antwortet.', mention: true, takes: 'cisWwln', win: true,
    flags: { '-c': 'so viele Anfragen schicken (Linux)', '-n': 'Linux: keine Namen auflösen. Windows: Anzahl der Anfragen', '-t': 'Windows: weiter pingen, bis du abbrichst. Linux: Lebensdauer (TTL) der Pakete', '-i': 'Abstand zwischen den Anfragen (Linux)', '-W': 'so lange auf Antwort warten (Linux)' },
  },
  traceroute: { g: 'net', what: 'Zeigt, über welche Stationen Pakete zum Ziel laufen.', plain: true, mention: true, flags: { '-n': 'keine Namen auflösen' } },
  netstat: {
    g: 'net', what: 'Zeigt Netzwerkverbindungen und offene Ports.', bare: true, mention: true, win: true,
    flags: { '-t': 'TCP-Verbindungen', '-u': 'UDP', '-l': 'nur wartende (offene) Ports', '-n': 'Zahlen statt Namen', '-p': 'welches Programm dazugehört (Linux)', '-a': 'alle Verbindungen', '-o': 'Windows: die Prozessnummer dazu', '-r': 'die Routentabelle', '-b': 'Windows: welches Programm dazugehört' },
  },
  ss: { g: 'net', what: 'Zeigt Netzwerkverbindungen und offene Ports (Nachfolger von netstat).', bare: true, flags: { '-t': 'TCP', '-u': 'UDP', '-l': 'nur wartende (offene) Ports', '-n': 'Zahlen statt Namen', '-p': 'welches Programm dazugehört', '-a': 'alle' } },
  arp: { g: 'net', what: 'Zeigt, welche Geräteadresse (MAC) zu welcher IP im lokalen Netz gehört.', bare: true, win: true, flags: { '-a': 'alle Einträge', '-n': 'Zahlen statt Namen' } },
  nslookup: { g: 'net', what: 'Fragt beim DNS nach, welche IP zu einem Namen gehört.', plain: true, mention: true, win: true, flags: {} },
  dig: { g: 'net', what: 'Fragt ausführlich beim DNS nach (Namen, IPs, Einträge).', word: true, flags: { '+short': 'nur die kurze Antwort', '-x': 'rückwärts: den Namen zu einer IP suchen' } },
  host: { g: 'net', what: 'Fragt kurz beim DNS nach.', word: true, takes: 't', flags: { '-t': 'welche Art Eintrag' } },
  whois: { g: 'net', what: 'Zeigt, auf wen eine Domain oder IP eingetragen ist.', plain: true, mention: true, flags: {} },
  tcpdump: { g: 'net', what: 'Schneidet Netzwerkverkehr mit.', mention: true, takes: 'iwrc', flags: { '-i': 'auf welcher Netzwerkkarte', '-w': 'in eine Datei schreiben', '-r': 'aus einer Datei lesen', '-n': 'Zahlen statt Namen', '-c': 'nach so vielen Paketen aufhören', '-v': 'ausführlicher', '-A': 'Inhalt als Text zeigen' } },
  wireshark: { g: 'net', what: 'Programm mit Fenster, um Netzwerkverkehr anzusehen.', mention: 'any', flags: {} },
  openvpn: { g: 'net', what: 'Baut eine verschlüsselte VPN-Verbindung auf, zum Beispiel ins Übungsnetz.', plain: true, mention: 'any', flags: { '--config': 'die Konfigurationsdatei (.ovpn)' } },
  lsof: { g: 'net', what: 'Zeigt, welche Dateien und Verbindungen Programme offen haben.', mention: true, takes: 'ip', flags: { '-i': 'nur Netzwerkverbindungen', '-p': 'nur dieser Prozess' } },

  // -------------------------------------------------------- explore, check
  nmap: {
    g: 'recon', what: 'Scannt einen Rechner: welche Ports offen sind und was dort läuft. Nur auf Ziele, die du prüfen darfst.', mention: 'any', whole: true,
    val: ['-p', '-oN', '-oX', '-oG', '-oA', '-iL', '--script', '--top-ports', '--min-rate', '--max-retries'],
    patterns: [[/^-p-$/, '-p-'], [/^-p[\dTU:,-]+$/, '-p'], [/^-T[0-5]$/, '-T<0-5>'], [/^-v{1,3}$/, '-v'], [/^-s[CVSTUANFX]{2,}$/, (option) => [...option.slice(2)].map((letter) => `-s${letter}`)]],
    flags: {
      '-sV': 'herausfinden, welches Programm in welcher Version hinter einem Port läuft',
      '-sC': 'die Standard-Skripte laufen lassen (sucht häufige Schwachstellen und Infos)',
      '-sS': 'SYN-Scan: baut die Verbindung nur halb auf (braucht root)',
      '-sT': 'normaler TCP-Scan mit ganzer Verbindung',
      '-sU': 'UDP-Ports scannen (dauert lange)',
      '-sn': 'nur prüfen, ob der Rechner da ist, ohne Portscan',
      '-sA': 'ACK-Scan, um Firewall-Regeln zu erkunden',
      '-sN': 'Null-Scan: Pakete ohne Markierungen',
      '-sF': 'FIN-Scan: Pakete nur mit der Markierung FIN',
      '-sX': 'Xmas-Scan: FIN, PSH und URG gesetzt',
      '-p': 'welche Ports geprüft werden',
      '-p-': 'alle 65535 Ports prüfen',
      '-F': 'schnell: nur die 100 häufigsten Ports',
      '--top-ports': 'nur die häufigsten Ports, so viele wie angegeben',
      '-O': 'das Betriebssystem erraten',
      '-A': 'alles Wichtige: System, Versionen, Skripte und Weg zum Ziel',
      '-Pn': 'nicht erst anpingen, sondern den Rechner als erreichbar ansehen',
      '-n': 'keine Namen auflösen (schneller)',
      '-T<0-5>': 'Tempo: 0 sehr langsam, 5 sehr schnell (-T4 ist üblich)',
      '-v': 'mehr Einzelheiten anzeigen',
      '--open': 'nur offene Ports zeigen',
      '--script': 'bestimmte Skripte laufen lassen (zum Beispiel vuln)',
      '--min-rate': 'mindestens so viele Pakete pro Sekunde',
      '--max-retries': 'wie oft höchstens nachgefragt wird',
      '--reason': 'begründen, warum ein Port als offen gilt',
      '-oN': 'Ergebnis als normale Textdatei speichern',
      '-oX': 'Ergebnis als XML speichern',
      '-oG': 'Ergebnis in einer Form speichern, die man gut durchsuchen kann',
      '-oA': 'in allen drei Formen speichern',
      '-iL': 'die Ziele aus einer Datei lesen',
    },
  },
  gobuster: {
    g: 'recon', what: 'Probiert Namen aus einer Wortliste durch und findet versteckte Seiten, Ordner oder Unterdomains.', mention: 'any', takes: 'uwtxodsbcaH',
    sub: { dir: 'Ordner und Dateien auf einer Webseite suchen', dns: 'Unterdomains suchen', vhost: 'weitere Webseiten auf demselben Server suchen', fuzz: 'an einer markierten Stelle (FUZZ) durchprobieren' },
    flags: {
      '-u': 'die Adresse der Webseite', '-w': 'die Wortliste', '-t': 'wie viele Anfragen gleichzeitig', '-x': 'auch mit diesen Dateiendungen suchen', '-o': 'Ergebnis in eine Datei schreiben',
      '-d': 'die Domain (im Modus dns)', '-k': 'ungültige HTTPS-Zertifikate hinnehmen', '-q': 'nur die Treffer anzeigen', '-r': 'Weiterleitungen folgen',
      '-s': 'diese Statuscodes zählen als Treffer', '-b': 'diese Statuscodes ausblenden', '-c': 'Cookies mitschicken', '-a': 'als anderer Browser ausgeben (User-Agent)',
      '-H': 'eine Kopfzeile mitschicken', '-e': 'ganze Adressen anzeigen',
    },
  },
  ffuf: {
    g: 'recon', what: 'Probiert sehr schnell Wörter an der Stelle FUZZ einer Adresse oder Anfrage durch.', mention: 'any', whole: true,
    val: ['-u', '-w', '-fc', '-fs', '-fw', '-fl', '-mc', '-t', '-H', '-X', '-d', '-e', '-o'],
    flags: { '-u': 'die Adresse, mit FUZZ an der gesuchten Stelle', '-w': 'die Wortliste', '-fc': 'Antworten mit diesem Statuscode ausblenden', '-fs': 'Antworten mit dieser Größe ausblenden', '-fw': 'Antworten mit so vielen Wörtern ausblenden', '-fl': 'Antworten mit so vielen Zeilen ausblenden', '-mc': 'nur diese Statuscodes zeigen', '-t': 'wie viele Anfragen gleichzeitig', '-H': 'eine Kopfzeile mitschicken', '-X': 'die Art der Anfrage (GET, POST …)', '-d': 'Daten der Anfrage', '-e': 'auch mit diesen Dateiendungen', '-o': 'Ergebnis in eine Datei schreiben' },
  },
  dirb: { g: 'recon', what: 'Sucht versteckte Ordner und Seiten mit einer Wortliste.', mention: 'any', whole: true, val: ['-o', '-X'], flags: { '-o': 'Ergebnis in eine Datei schreiben', '-X': 'auch mit diesen Dateiendungen' } },
  dirsearch: { g: 'recon', what: 'Sucht versteckte Ordner und Seiten auf einer Webseite.', mention: 'any', takes: 'uew', flags: { '-u': 'die Adresse', '-e': 'Dateiendungen', '-w': 'die Wortliste' } },
  nikto: { g: 'recon', what: 'Prüft einen Webserver auf bekannte Schwachstellen und Fehleinstellungen.', mention: 'any', whole: true, val: ['-h', '-p', '-o'], flags: { '-h': 'das Ziel (Host oder Adresse)', '-p': 'der Port', '-o': 'Ergebnis in eine Datei schreiben' } },
  hydra: {
    g: 'recon', what: 'Probiert Passwörter an einem Anmeldedienst durch. Nur dort, wo du prüfen darfst.', mention: 'any', takes: 'lLpPtsomwM',
    flags: { '-l': 'ein bestimmter Benutzername', '-L': 'eine Liste von Benutzernamen', '-p': 'ein bestimmtes Passwort', '-P': 'eine Liste von Passwörtern', '-t': 'wie viele Versuche gleichzeitig', '-f': 'beim ersten Treffer aufhören', '-V': 'jeden Versuch anzeigen', '-v': 'ausführlicher', '-s': 'ein anderer Port', '-o': 'Treffer in eine Datei schreiben' },
  },
  john: { g: 'recon', what: 'John the Ripper: findet Passwörter zu Hashes durch Ausprobieren.', mention: true, whole: true, flags: { '--wordlist': 'die Liste der Passwörter', '--format': 'die Art des Hashes', '--show': 'gefundene Passwörter anzeigen' } },
  ssh2john: { g: 'recon', what: 'Macht aus einem geschützten SSH-Schlüssel etwas, das John knacken kann.', plain: true, mention: true, flags: {} },
  zip2john: { g: 'recon', what: 'Macht aus einem geschützten ZIP-Archiv etwas, das John knacken kann.', plain: true, mention: true, flags: {} },
  hashcat: { g: 'recon', what: 'Findet Passwörter zu Hashes durch Ausprobieren, sehr schnell mit der Grafikkarte.', mention: 'any', takes: 'mao', flags: { '-m': 'die Art des Hashes (0 ist MD5)', '-a': 'die Art des Angriffs (0 ist Wortliste)', '-o': 'Treffer in eine Datei schreiben', '--show': 'gefundene Passwörter anzeigen', '--force': 'Warnungen übergehen' } },
  sqlmap: { g: 'recon', what: 'Sucht und nutzt SQL-Injection, also Lücken in Datenbankabfragen.', mention: 'any', whole: true, val: ['-u', '-r', '-D', '-T', '-p'], flags: { '-u': 'die Adresse', '-r': 'eine gespeicherte Anfrage aus einer Datei', '--dbs': 'die Datenbanken auflisten', '--tables': 'die Tabellen auflisten', '--dump': 'den Inhalt auslesen', '--batch': 'alle Rückfragen mit der Vorgabe beantworten', '--forms': 'Formulare der Seite mit prüfen', '-D': 'welche Datenbank', '-T': 'welche Tabelle', '-p': 'welcher Parameter' } },
  enum4linux: { g: 'recon', what: 'Sammelt Infos über Freigaben und Benutzer eines Windows- oder Samba-Rechners.', mention: 'any', flags: { '-a': 'alle üblichen Abfragen', '-U': 'Benutzer auflisten', '-S': 'Freigaben auflisten' } },
  smbmap: { g: 'recon', what: 'Zeigt Netzwerk-Freigaben und was du darin darfst.', mention: 'any', takes: 'Hup', flags: { '-H': 'der Zielrechner', '-u': 'Benutzername', '-p': 'Passwort' } },
  searchsploit: { g: 'recon', what: 'Sucht in der Exploit-Datenbank nach bekannten Lücken zu einem Programm.', mention: 'any', takes: 'mx', flags: { '-m': 'den Fund in den Ordner kopieren', '-x': 'den Fund ansehen' } },
  msfconsole: { g: 'recon', what: 'Die Konsole von Metasploit, einem Werkzeugkasten für Sicherheitstests.', bare: true, mention: 'any', flags: { '-q': 'ohne Begrüßungsbild starten' } },
  msfvenom: { g: 'recon', what: 'Erzeugt Schadcode-Bausteine (Payloads) für erlaubte Sicherheitstests.', mention: 'any', takes: 'pfoei', flags: { '-p': 'welche Payload', '-f': 'das Dateiformat', '-o': 'die Ausgabedatei', '-e': 'der Kodierer', '-i': 'wie oft kodiert wird' } },

  // ------------------------------------------------------- connect, move
  ssh: {
    g: 'connect', what: 'Meldet dich verschlüsselt an einem anderen Rechner an.', mention: true, plain: true, takes: 'ipLRDol',
    flags: { '-i': 'mit diesem privaten Schlüssel anmelden', '-p': 'der Port (normal ist 22)', '-l': 'der Benutzername', '-L': 'einen Port von dir zum anderen Rechner durchreichen', '-R': 'einen Port des anderen Rechners zu dir durchreichen', '-D': 'als Vermittler (SOCKS-Proxy) dienen', '-N': 'keinen Befehl ausführen, nur durchreichen', '-f': 'im Hintergrund weiterlaufen', '-o': 'eine Einstellung mitgeben', '-v': 'ausführlich, gut zur Fehlersuche', '-X': 'auch Fenster übertragen' },
  },
  'ssh-keygen': { g: 'connect', what: 'Erzeugt ein Schlüsselpaar für die Anmeldung per SSH.', bare: true, mention: true, takes: 'tbfC', flags: { '-t': 'die Art des Schlüssels (zum Beispiel ed25519)', '-b': 'die Länge in Bit', '-f': 'der Dateiname', '-C': 'ein Kommentar' } },
  scp: { g: 'connect', what: 'Kopiert Dateien verschlüsselt von oder zu einem anderen Rechner (über SSH).', mention: true, takes: 'iPo', flags: { '-r': 'ganze Ordner', '-P': 'der Port (großes P)', '-i': 'mit diesem privaten Schlüssel' } },
  ftp: { g: 'connect', what: 'Überträgt Dateien mit einem FTP-Server, unverschlüsselt. „anonymous“ geht manchmal ohne Passwort.', bare: true, plain: true, mention: true, flags: {} },
  sftp: { g: 'connect', what: 'Überträgt Dateien verschlüsselt über SSH.', plain: true, mention: true, takes: 'iPo', flags: { '-P': 'der Port', '-i': 'mit diesem privaten Schlüssel' } },
  telnet: { g: 'connect', what: 'Verbindet unverschlüsselt mit einem Port; alles ist mitlesbar.', plain: true, mention: true, flags: {} },
  nc: {
    g: 'connect', what: 'Netcat: baut Verbindungen zu Ports auf oder wartet selbst auf eine.', mention: true, takes: 'pwe',
    flags: { '-l': 'auf eine Verbindung warten (lauschen)', '-v': 'ausführlich melden, was passiert', '-n': 'keine Namen auflösen, nur IP-Adressen', '-p': 'der eigene Port (mit -l: auf diesem Port warten)', '-e': 'bei Verbindung dieses Programm starten (nicht in jeder Version)', '-z': 'nur prüfen, ob ein Port offen ist', '-u': 'UDP statt TCP', '-w': 'so viele Sekunden warten', '-k': 'nach einer Verbindung weiter warten' },
  },
  curl: {
    g: 'connect', what: 'Ruft eine Adresse ab, zum Beispiel eine Webseite, und zeigt die Antwort.', mention: true, plain: true, takes: 'oXdHuAbcFTxm',
    flags: {
      '-I': 'nur die Kopfzeilen der Antwort holen', '-i': 'Kopfzeilen mit ausgeben', '-s': 'ohne Fortschrittsanzeige', '-S': 'Fehler trotz -s zeigen', '-o': 'in diese Datei speichern', '-O': 'unter dem Namen vom Server speichern',
      '-L': 'Weiterleitungen folgen', '-v': 'ausführlich: Anfrage und Antwort zeigen', '-X': 'die Art der Anfrage (GET, POST, PUT …)', '-d': 'Daten mitschicken (als POST)', '-H': 'eine Kopfzeile mitschicken',
      '-k': 'ungültige HTTPS-Zertifikate hinnehmen', '-u': 'Benutzer:Passwort mitschicken', '-A': 'als anderer Browser ausgeben (User-Agent)', '-b': 'Cookies mitschicken', '-c': 'Cookies speichern',
      '-F': 'Formular mit Datei hochladen', '-f': 'bei einem Serverfehler nichts ausgeben', '-x': 'über diesen Proxy', '-T': 'diese Datei hochladen',
    },
  },
  wget: { g: 'connect', what: 'Lädt eine Datei von einer Adresse herunter.', mention: true, takes: 'OPo', flags: { '-O': 'unter diesem Namen speichern', '-q': 'ohne Meldungen', '-r': 'auch verlinkte Seiten laden', '-P': 'in diesen Ordner speichern', '-c': 'abgebrochenen Download fortsetzen', '--no-check-certificate': 'HTTPS-Zertifikat nicht prüfen' } },
  smbclient: { g: 'connect', what: 'Greift auf Windows-Freigaben (SMB) zu, ähnlich wie ein FTP-Programm.', mention: 'any', takes: 'LUp', flags: { '-L': 'die Freigaben auflisten', '-N': 'ohne Passwort', '-U': 'mit diesem Benutzernamen', '-p': 'der Port' } },
  xfreerdp: { g: 'connect', what: 'Verbindet mit dem Bildschirm eines Windows-Rechners (Remote Desktop).', mention: true, win: true, flags: { '/u:': 'der Benutzername', '/p:': 'das Passwort', '/v:': 'die Adresse des Rechners', '/cert:': 'wie mit dem Zertifikat umgegangen wird' } },
  rdesktop: { g: 'connect', what: 'Verbindet mit einem Windows-Rechner (Remote Desktop).', plain: true, mention: true, takes: 'up', flags: { '-u': 'der Benutzername', '-p': 'das Passwort' } },
  'evil-winrm': { g: 'connect', what: 'Öffnet eine Shell auf einem Windows-Rechner über die Fernverwaltung (WinRM).', mention: 'any', takes: 'iupH', flags: { '-i': 'die Adresse des Rechners', '-u': 'der Benutzername', '-p': 'das Passwort', '-H': 'Anmeldung mit NTLM-Hash' } },
  git: { g: 'connect', what: 'Verwaltet Versionen von Quelltext.', mention: 'any', flags: {}, sub: { clone: 'ein Projekt herunterladen', log: 'die Geschichte der Änderungen zeigen', status: 'zeigen, was geändert ist', show: 'eine Änderung ansehen', pull: 'Neues holen', diff: 'Unterschiede zeigen' } },

  // -------------------------------------------------------- pack, decode
  tar: { g: 'data', what: 'Packt Dateien in ein Archiv oder holt sie wieder heraus.', mention: true, takes: 'fC', flags: { '-x': 'auspacken', '-c': 'neu packen', '-t': 'nur den Inhalt zeigen', '-v': 'jede Datei nennen', '-f': 'der Name des Archivs folgt', '-z': 'mit gzip (.gz)', '-j': 'mit bzip2 (.bz2)', '-J': 'mit xz (.xz)', '-C': 'in diesen Ordner' } },
  gzip: { g: 'data', what: 'Komprimiert eine Datei (.gz).', mention: true, flags: { '-d': 'wieder entpacken', '-k': 'das Original behalten' } },
  gunzip: { g: 'data', what: 'Entpackt eine .gz-Datei.', plain: true, mention: true, flags: {} },
  zip: { g: 'data', what: 'Packt Dateien in ein ZIP-Archiv.', word: true, flags: { '-r': 'Ordner mit Inhalt', '-e': 'mit Passwort verschlüsseln' } },
  unzip: { g: 'data', what: 'Entpackt ein ZIP-Archiv.', plain: true, mention: true, takes: 'dP', flags: { '-l': 'nur den Inhalt zeigen', '-d': 'in diesen Ordner', '-P': 'mit diesem Passwort' } },
  base64: { g: 'data', what: 'Wandelt Daten in Base64-Text um und zurück. Das ist keine Verschlüsselung.', mention: true, takes: 'w', flags: { '-d': 'zurückverwandeln (dekodieren)', '-w': 'Zeilenlänge (0: keine Umbrüche)' } },
  md5sum: { g: 'data', what: 'Berechnet den MD5-Fingerabdruck (Hash) einer Datei.', mention: true, plain: true, flags: { '-c': 'gegen eine Liste prüfen' } },
  sha1sum: { g: 'data', what: 'Berechnet den SHA-1-Fingerabdruck (Hash) einer Datei.', mention: true, plain: true, flags: { '-c': 'gegen eine Liste prüfen' } },
  sha256sum: { g: 'data', what: 'Berechnet den SHA-256-Fingerabdruck (Hash) einer Datei.', mention: true, plain: true, flags: { '-c': 'gegen eine Liste prüfen' } },
  openssl: { g: 'data', what: 'Werkzeugkasten für Verschlüsselung und Zertifikate.', mention: true, whole: true, flags: {} },
  gpg: { g: 'data', what: 'Verschlüsselt, entschlüsselt und unterschreibt Dateien.', mention: true, flags: { '-d': 'entschlüsseln', '-c': 'mit Passwort verschlüsseln', '--import': 'einen Schlüssel einlesen' } },

  // ------------------------------------------------------ shell characters
  '|': { g: 'shell', what: 'Gibt die Ausgabe eines Befehls an den nächsten weiter („Pipe“).', flags: {} },
  '>': { g: 'shell', what: 'Schreibt die Ausgabe in eine Datei und überschreibt sie dabei.', flags: {} },
  '>>': { g: 'shell', what: 'Hängt die Ausgabe an das Ende einer Datei an.', flags: {} },
  '2>/dev/null': { g: 'shell', what: 'Wirft Fehlermeldungen weg, damit nur das Ergebnis bleibt.', flags: {} },
  '&&': { g: 'shell', what: 'Führt den nächsten Befehl nur aus, wenn der davor geklappt hat.', flags: {} },
  './': { g: 'shell', what: 'Startet ein Programm oder Skript, das im aktuellen Ordner liegt.', flags: {} },

  // -------------------------------------------------------------- Windows
  dir: { g: 'windows', what: 'Zeigt, was in einem Ordner liegt (wie ls).', bare: true, win: true, word: true, flags: { '/a': 'auch versteckte Dateien', '/s': 'auch alle Unterordner', '/b': 'nur die Namen', '/q': 'mit Besitzer' } },
  type: { g: 'windows', what: 'Gibt den Inhalt einer Datei aus (wie cat).', win: true, word: true, flags: {} },
  copy: { g: 'windows', what: 'Kopiert Dateien.', win: true, word: true, flags: { '/y': 'ohne Nachfrage überschreiben' } },
  move: { g: 'windows', what: 'Verschiebt Dateien.', win: true, word: true, flags: { '/y': 'ohne Nachfrage überschreiben' } },
  del: { g: 'windows', what: 'Löscht Dateien.', win: true, word: true, flags: { '/f': 'auch schreibgeschützte', '/s': 'auch in Unterordnern', '/q': 'ohne Nachfrage' } },
  ren: { g: 'windows', what: 'Benennt eine Datei um.', win: true, flags: {} },
  cls: { g: 'windows', what: 'Leert das Fenster.', bare: true, win: true, flags: {} },
  ipconfig: { g: 'windows', what: 'Zeigt die IP-Adressen des Windows-Rechners.', bare: true, mention: 'any', win: true, flags: { '/all': 'alle Einzelheiten, auch MAC und DNS', '/release': 'die Adresse abgeben', '/renew': 'eine neue Adresse holen', '/flushdns': 'gemerkte DNS-Antworten löschen' } },
  tracert: { g: 'windows', what: 'Zeigt den Weg der Pakete zum Ziel (wie traceroute).', win: true, plain: true, mention: true, flags: { '-d': 'keine Namen auflösen', '/d': 'keine Namen auflösen' } },
  findstr: { g: 'windows', what: 'Sucht Text in Dateien oder Ausgaben (wie grep).', win: true, mention: true, flags: { '/i': 'Groß- und Kleinschreibung egal', '/s': 'auch in Unterordnern', '/n': 'mit Zeilennummer' } },
  systeminfo: { g: 'windows', what: 'Zeigt ausführliche Angaben zu Windows und dem Rechner.', bare: true, mention: true, win: true, flags: {} },
  tasklist: { g: 'windows', what: 'Listet laufende Programme auf.', bare: true, mention: true, win: true, flags: { '/svc': 'die Dienste dazu', '/v': 'ausführlich' } },
  taskkill: { g: 'windows', what: 'Beendet ein laufendes Programm.', win: true, mention: true, flags: { '/f': 'sofort, ohne Nachfrage', '/pid': 'nach Prozessnummer', '/im': 'nach Programmname' } },
  net: { g: 'windows', what: 'Verwaltet Benutzer, Gruppen, Freigaben und Dienste unter Windows.', win: true, word: true, sub: { user: 'Benutzer zeigen oder ändern', localgroup: 'lokale Gruppen zeigen oder ändern', share: 'Freigaben zeigen', use: 'mit einer Freigabe verbinden', start: 'Dienste zeigen oder starten', stop: 'Dienst anhalten' }, flags: { '/add': 'hinzufügen', '/delete': 'entfernen' } },
  icacls: { g: 'windows', what: 'Zeigt und ändert Datei-Rechte unter Windows.', win: true, mention: true, flags: { '/grant': 'ein Recht geben', '/t': 'auch Unterordner' } },
  reg: { g: 'windows', what: 'Liest und ändert die Windows-Registry (Datenbank der Einstellungen).', win: true, word: true, sub: { query: 'Einträge lesen', add: 'Eintrag anlegen', delete: 'Eintrag löschen' }, flags: { '/s': 'mit allen Unterschlüsseln', '/v': 'ein bestimmter Wert' } },
  certutil: { g: 'windows', what: 'Werkzeug für Zertifikate; wird in Übungen auch zum Herunterladen von Dateien benutzt.', win: true, mention: true, whole: true, flags: { '-urlcache': 'eine Datei von einer Adresse holen', '-split': 'in Teilen speichern', '-f': 'überschreiben, neu holen', '-hashfile': 'den Hash einer Datei berechnen' } },
  powershell: { g: 'windows', what: 'Die neuere Windows-Shell.', bare: true, mention: 'any', win: true, whole: true, val: ['-c', '-command', '-ep', '-w'], flags: { '-c': 'diesen Befehl ausführen', '-ep': 'Regel, ob Skripte laufen dürfen (bypass: übergehen)', '-nop': 'ohne eigenes Profil starten', '-enc': 'ein Base64-kodierter Befehl', '-w': 'wie das Fenster erscheint' } },
  'Get-ChildItem': { g: 'windows', what: 'PowerShell: zeigt Dateien und Ordner (wie ls).', bare: true, win: true, mention: true, whole: true, val: ['-Path', '-Filter', '-Include'], flags: { '-Recurse': 'auch Unterordner', '-Force': 'auch versteckte', '-Path': 'in diesem Ordner', '-Filter': 'nur passende Namen' } },
  'Get-Content': { g: 'windows', what: 'PowerShell: gibt den Inhalt einer Datei aus.', win: true, mention: true, whole: true, val: ['-Path'], flags: { '-Path': 'welche Datei' } },
  'Get-Process': { g: 'windows', what: 'PowerShell: listet laufende Programme auf.', bare: true, win: true, mention: true, whole: true, flags: {} },
  'Get-Service': { g: 'windows', what: 'PowerShell: listet Dienste auf.', bare: true, win: true, mention: true, whole: true, flags: {} },
  'Get-LocalUser': { g: 'windows', what: 'PowerShell: listet die lokalen Benutzer auf.', bare: true, win: true, mention: true, whole: true, flags: {} },
  'Get-Help': { g: 'windows', what: 'PowerShell: zeigt die Hilfe zu einem Befehl.', win: true, mention: true, whole: true, flags: {} },
  'Select-String': { g: 'windows', what: 'PowerShell: sucht Text in Dateien (wie grep).', win: true, mention: true, whole: true, val: ['-Path', '-Pattern'], flags: { '-Path': 'in welchen Dateien', '-Pattern': 'wonach gesucht wird' } },
  'Invoke-WebRequest': { g: 'windows', what: 'PowerShell: ruft eine Adresse ab oder lädt eine Datei.', win: true, mention: true, whole: true, val: ['-Uri', '-OutFile'], flags: { '-Uri': 'die Adresse', '-OutFile': 'in diese Datei speichern', '-UseBasicParsing': 'die Seite nicht weiter auswerten' } },
};

/** Other names for the same thing. */
export const ALIASES = { netcat: 'nc', ncat: 'nc', vi: 'vim', python: 'python3', egrep: 'grep', 'apt-get': 'apt', ll: 'ls' };

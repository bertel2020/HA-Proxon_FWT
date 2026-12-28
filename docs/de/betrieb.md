[← README](../../README.md) · [English](../en/operation.md)

# Betrieb

## Filter und Wartung

Der Gerätefilter wird nach **180 Tagen** getauscht (einstellbar in den Optionen). Die Anlage meldet den Wechsel selbst; wird er **21 Tage nach dieser Meldung** nicht gemacht, **schaltet sie zwangsweise ab**. Die Integration zählt beides mit:

- **Alter Gerätefilter** zeigt die Tage seit dem letzten Wechsel, **Tage bis Zwangsabschaltung** läuft ab der Meldung rückwärts.
- Meldet die Anlage den Wechsel, erscheint in Home Assistant unter Einstellungen → System → **Reparaturen** ein Eintrag „Gerätefilter wechseln“. In den letzten sieben Tagen ist er ein Fehler, vorher eine Warnung.
- Nach dem Tausch **Filter getauscht** drücken (Button oder Panel). Die Integration erkennt den Wechsel auch selbst, sobald die Anlage die Meldung zurücknimmt.
- Die Anlage hat **zwei Filtereinschübe** (Frischluft und Abluft). Der „Gerätefilter“ meint beide, beide tauschen.
- Ein **Umluftfilter** ist reine Zubehörsache und wird nur angezeigt, wenn er in den Optionen angegeben ist.

Die Zähler laufen in der Integration und überstehen Neustarts. Beim ersten Start ist das Alter unbekannt, bis du einmal **Filter getauscht** drückst oder die Anlage einen Wechsel meldet.

## Stoßlüften

Der Schalter **Stoßlüften** schaltet auf die höchste Stufe (Intensivlüftung im Komfort-Betrieb, sonst Lüfterstufe 4) und stellt nach der gewählten Dauer **automatisch** den vorherigen Zustand wieder her, einschließlich Lüfter-Automatik. Der Timer läuft in der Integration, braucht also weder das Panel noch eine Automation und überlebt einen Neustart von Home Assistant. Der Schalter selbst nutzt die Standarddauer aus den Optionen (30 Minuten). Mit dem Dienst `proxon_modbus.start_boost` und dem Feld `minutes` (5–120) lässt sich die Dauer pro Aufruf wählen; das Panel bietet dafür die Knöpfe 15, 30 und 60 Minuten. Erneutes Einschalten verlängert die Zeit. Das Attribut `until` nennt das Ende. Der Schalter ist nicht verfügbar, wenn die Anlage in ihrer aktuellen Betriebsart keine höchste Stufe zulässt. Im Panel steht er in der Karte „Betrieb“.

## Legionellenschutz (Trinkwasser-Wärmepumpe)

Der Legionellenschutz heizt den Speicher auf, wenn das Wasser länger als einen einstellbaren Abstand nicht heiß genug war. Er gilt nur für eine Trinkwasser-Wärmepumpe, die in der Integration angelegt ist (nicht für den Blueprint), und ist **zunächst ausgeschaltet**.

**Grenzen**

- Die **Leitungen werden nicht desinfiziert**, es geht nur um das Wasser im Speicher.
- Es gibt **nur einen Messpunkt**. An anderen Stellen im Speicher kann das Wasser kälter sein.
- **Verbrühungsgefahr:** An der Zapfstelle kann das Wasser über 60 °C heiß sein.
- Die Wärmepumpe **muss die eingestellte Temperatur selbst erreichen** (mit ihrem eigenen Sollwert). Die Integration schaltet nur die beiden Freigaben (normal und PV), sie verstellt nichts am Gerät.

**Einschalten und einstellen:** im [Seitenpanel](panel.md) unter **Einstellungen → Warmwasser**, Karte „Legionellenschutz“, Schalter **Funktion aktiv**.

| Wert | Standard | Bereich |
|---|---|---|
| Abstand | 30 Tage | 7–90 Tage |
| Temperatur | 60 °C | 55–65 °C |
| Haltezeit | 60 min | 10–180 min |

**Was als erledigt zählt:** Die Haltezeit beginnt, sobald die Temperatur erreicht ist, und läuft weiter, solange das Wasser höchstens 2 K darunter liegt. Fällt es tiefer oder fehlen länger als 5 Minuten die Messwerte, beginnt sie neu. Das gilt in jedem Programm: Wurde das Wasser durch PV-Betrieb oder von Hand heiß genug, zählt das auch, und der nächste Lauf verschiebt sich, ohne dass ein eigener Lauf nötig war. Solange noch kein solcher Zeitpunkt bekannt ist (meist direkt nach dem Einschalten), ist **sofort ein Lauf fällig**.

**Wann ein Lauf startet**

- Ein fälliger Lauf wartet bis zu **3 Tage auf PV-Überschuss**. Danach startet er auch ohne, aber nur tagsüber (nach dem Helligkeitssensor, ohne ihn zwischen 10 und 16 Uhr). Das im Panel genannte „spätestens“ kann deshalb auch erst der Tag danach werden.
- PV-Überschuss zählt wie beim PV-Betrieb nur über der **Mindesttemperatur für PV-Betrieb** (Standard 5 °C). Ist es kälter, startet ein fälliger Lauf erst nach den 3 Tagen, ohne PV.
- Unter der **Frostgrenze** startet kein Lauf. Ein begonnener Lauf geht weiter, auch wenn es kälter wird.
- Die **Mindestlaufzeit** und die **Mindestpause** gelten weiter. Wartet ein Lauf auf das Ende der Mindestpause, zeigt das Panel „Wartet“. Programm und Wasserheizer zeigen „Legionellenschutz“ erst, wenn er heizt.
- Von Hand geht es mit **Jetzt starten**, auch nachts und ohne PV-Überschuss.

**Während des Laufs** hat der Legionellenschutz Vorrang vor allen anderen Programmen, auch über die Nacht. Nach der Haltezeit endet er, und die normale Regelung übernimmt.

**Wenn es nicht klappt:** Ist die Temperatur nach 12 Stunden nicht lange genug gehalten, endet der Lauf. Ein Hinweis erscheint hinter der Glocke im Panel und unter Einstellungen → System → **Reparaturen**. Der nächste Versuch startet frühestens am nächsten Tag.

**Beenden**

- **Abbrechen:** Der Lauf endet, automatisch startet frühestens am nächsten Tag wieder einer.
- **Funktion aktiv** ausschalten: beendet den Lauf, die normale Regelung übernimmt.
- **Regelung aktiv** ausschalten: beendet den Lauf ebenfalls. Dabei wird aber nichts geschaltet, die Freigaben bleiben also, wie sie gerade sind. Die PV-Freigabe geht erst aus, wenn die Regelung wieder aktiv ist; bei Bedarf selbst ausschalten. Ist noch ein Lauf fällig, kann er nach dem Wiedereinschalten sofort starten.

**Probelauf:** Ohne „Regelung aktiv“ wird nichts geschaltet. Das Panel zeigt nur, was passieren würde; **Jetzt starten** ist dann nicht möglich.

## Blueprints

Vier Automatisierungs-Vorlagen liegen unter [`blueprints/automation/proxon_modbus`](../../blueprints/automation/proxon_modbus):

| Blueprint | Import | Zweck |
|---|---|---|
| CO₂-gesteuerte Intensivlüftung | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/co2_intensive_ventilation.yaml) | Bei hohem CO₂-Wert in den Komfort-Modus wechseln und die Intensivlüftung einschalten; danach Intensivlüftung aus und vorherige Betriebsart wiederherstellen. Die Intensivlüftung gibt es am Gerät nur im Komfort-Modus. |
| Wartung und Störung melden | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/maintenance_alert.yaml) | Benachrichtigung (frei wählbar) bei Filterwechsel oder Systemfehler. |
| Nachtabsenkung der Lüfterstufe | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/night_setback.yaml) | Nachts eine niedrigere Lüfterstufe, morgens wieder die normale (nur Eco Sommer/Winter, Lüfter-Automatik aus). |
| Trinkwasser-Wärmepumpe mit PV-Überschuss | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/twwp_pv.yaml) | Regelt die Freigabe einer Trinkwasser-Wärmepumpe (TWWP) nach Wassertemperatur, PV-Überschuss und Tageszeit (PV-Betrieb, Normalbetrieb, Minimumbetrieb, Nachtabschaltung); schaltet bei ausgefallenem Sensor ab. Unabhängig von Modbus: Die TWWP wird nur über zwei Freigabe-Schalter gesteuert. Hysterese einstellbar. Dieselbe Regelung steckt als Unterintegration in der Integration, nicht beide für dieselben Schalter verwenden. |

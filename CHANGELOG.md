# Änderungsprotokoll

*[🇬🇧 English version](CHANGELOG.en.md)*

## Unveröffentlicht

**Geändert**
- **Dashboard-Karte, Anlagenschema:**
  - Die einfache Ansicht zeigt jetzt alles Wichtige: beide Luftwege durch den Wärmetauscher, darunter Wärmepumpe, Kompressor, Ventilatoren, Vorwärme, Verdampfer, Kondensator und Gerätefilter.
  - Sie gilt jetzt in Karten unter 620 px (bisher 420 px), weil das volle Schema darunter rechts abgeschnitten war.
- **Dashboard-Karte, Räume:**
  - Kacheln und Liste sind gleich aufgebaut: Name, Ist → Soll, Zustand als Text, CO₂ und Feuchte.
  - Die Farblegende und die doppelten Pfeile entfallen.
- **Luftwege:** Bei offenem Bypass führt die Abluft sichtbar am Wärmetauscher vorbei (Karte und Seitenpanel).

**Behoben**
- **Ohne Verbindung zur Anlage:**
  - Karte und Seitenpanel melden „Anlage nicht erreichbar“, statt „Wärmepumpe aus“ oder einen Hinweis zur Lüfterstufe zu zeigen.
  - Räume ohne Messwert stehen auf „Keine Daten“, der Bereich Wartung bleibt sichtbar.
- **Räume:** Eine Abweichung vom Soll wird nicht mehr als „ok“ angezeigt.
- **Doku:** Die wirkungslose Option `max_fan_rpm` ist entfernt.

## 2.8.0 – 2026-12-28

**Geändert**
- **Vorbereitung auf Home Assistant 2027.8:** Geräte entfallener Räume werden über den neuen Weg der Geräteverwaltung entfernt; der bisherige entfällt mit 2027.8. Am Verhalten ändert sich nichts.
- **Seitenpanel, aufgeräumt:**
  - **Warmwasser:** Die Karte „Regelung“ ist kompakter: schmale Skala, die drei Sollwerte nebeneinander. Am breiten Bildschirm sind „Speicher“ und „Regelung“ gleich hoch.
  - **Hinweise hinter einer Glocke:** Die Karte „Auffälligkeiten“ entfällt. Eine Glocke in der Kopfzeile zählt die Hinweise und zeigt sie auf jeder Ansicht, dazu den Stand von System und Gerätefilter (am Handy als Blatt von unten). Ein Systemfehler zählt jetzt mit. An den Reitern steht statt der Zahl ein Punkt.
  - **Luftwege am Handy:** Beide Luftwege laufen durch den Wärmetauscher mit der Rückwärmzahl in der Mitte, statt vier Kästen mit Pfeilen. Heizt oder kühlt die Wärmepumpe die Zuluft nach, steht das darunter.
  - **Diagnose:** Die Messwerte stehen in einer schlichten Karte ohne farbige Kästen. Laufzeit, Starts und PTC-Verbrauch sind eine Tabelle mit „Heute“ und „Gesamt“.
  - **Helle Farbschemas kräftiger:** Der Seitengrund ist dunkler, die Karten haben Rahmen und Schatten, die Kacheln der Übersicht mehr Farbe. Das gilt für Ozean, Wald und Graphit; die dunklen Farben bleiben.

**Neu**
- **Legionellenschutz für die Trinkwasser-Wärmepumpe:**
  - **Einstellungen:** unter „Einstellungen → Warmwasser“ einschaltbar (standardmäßig aus): Abstand 30 Tage (7–90), Temperatur 60 °C (55–65), Haltezeit 60 min (10–180). Dazu neue Entitäten für Schalter, Werte, Starten, Abbrechen, Status und „zuletzt erreicht“.
  - **Ablauf:** War das Wasser länger als der Abstand nicht heiß genug, heizt die Wärmepumpe den Speicher auf. Ein fälliger Lauf wartet bis zu 3 Tage auf PV-Überschuss (wie beim PV-Betrieb nur über der „Mindesttemperatur für PV-Betrieb“), danach startet er tagsüber auch ohne; unter der Frostgrenze startet keiner. Er hat Vorrang vor den anderen Programmen. Wurde das Wasser ohnehin heiß genug, verschiebt sich der nächste Lauf. Direkt nach dem Einschalten ist der letzte Zeitpunkt meist unbekannt, dann ist sofort ein Lauf fällig.
  - **Anzeige:** eigener Abschnitt in der Karte „Regelung“ im Reiter „Warmwasser“ mit letztem und nächstem Termin, Fortschritt, „Jetzt starten“ und „Abbrechen“. Gelingt ein Lauf in 12 Stunden nicht, kommt ein Hinweis in der Glocke und unter „Reparaturen“, und frühestens am nächsten Tag folgt ein neuer Versuch.
  - **Grenzen:** Die Leitungen werden nicht desinfiziert, es gibt nur einen Messpunkt, an der Zapfstelle besteht Verbrühungsgefahr (über 60 °C), und die Wärmepumpe muss die Temperatur selbst erreichen; die Integration schaltet nur die Freigaben. Ohne „Regelung aktiv“ wird nichts geschaltet.

**Behoben**
- **Verbindung neu konfigurieren:** Die Integration lädt danach nur noch einmal statt doppelt neu, die Warnung dazu im Home-Assistant-Protokoll entfällt.
- **Hinweise im Seitenpanel:** Sie folgen jetzt den aktuellen Werten. Bisher blieben sie auf dem Stand, den sie beim Öffnen der Seite hatten.
- **Lüfterstufe im Seitenpanel:** Die gewählte Stufe steht immer in Weiß auf der dunklen Schaltfläche. Mit manchen Home-Assistant-Themes war sie dunkel und kaum lesbar.

## 2.7.0 – 2026-12-23

**Geändert**
- **Oberfläche neu:** Das Seitenpanel „Proxon FWT“ hat einen neuen Aufbau und eine neue Bedienung. Die Dashboard-Karte behält ihren Aufbau.
  - **Kopfzeile:** eine Zeile mit Zustand unter dem Namen (z. B. „Heizt · Eco Winter“), Reitern mit Linien-Icons sowie Lupe und Zahnrad am rechten Ende. In schmaleren Fenstern am Desktop stehen die Reiter in einer zweiten Zeile, am Handy bleiben sie als Leiste am unteren Rand.
  - **Übersicht:** Kacheln für Wärmepumpe, Zuluft (mit Verlauf und Rückwärmzahl), Räume, Warmwasser und Gerätefilter, jede führt zu ihrer Ansicht. „Auffälligkeiten“ zeigt höchstens drei Hinweise und darunter Systemfehler und Filter als Chips. Die Hinweise sind damit aus „Diagnose“ hierher gezogen; die Zahl der Warnungen und Fehler steht jetzt am Reiter, zu dem sie führen. Die Karte „Betrieb“ ist ruhiger.
  - **Räume:** Karten mit großer Ist-Temperatur, Balken und Soll-Regler statt Ring; der Ring bleibt im Raum-Dialog. Darüber die Zusammenfassung und Filter mit Anzahl der Räume.
  - **Warmwasser:** Kopfkarte mit Zustand, Begründung, Freigaben, PV-Status und den Programmen der letzten 24 Stunden. Die Messwerte am Speicher stehen als Zeilen, die Sollwerte mit „−“ und „+“ untereinander. Die Reiter Verlauf und Diagnose haben dieselbe Kartenform. Der Speicher ist höher gezeichnet und überarbeitet: räumliche Schattierung, Kopf mit Luftstutzen, Lüftergitter und Display, Wasseranschlüsse, Messwert direkt im Wasser mit Fühler an der Messstelle, schlichte Soll-Marken (kräftig, wenn erreicht), Sonne oder Mond im Oberteil.
  - **Suche:** Strg/⌘ K oder die Lupe findet Räume, Messwerte, Seiten und Aktionen (Stoßlüften, Intensivlüftung, Betriebsart, „Filter getauscht“), bedienbar mit ↑↓, Enter, Tab und Esc.
  - **Einstellungen:** eigene Seite hinter dem Zahnrad mit Seitenleiste (am Handy als Liste): Verbindung, Räume und Sensoren, Lüftung und Filter, Eigene Messwerte, Warmwasser, Darstellung sowie „Hilfe und Info“. „Stufe nach Wärmepumpe wiederherstellen“ mit Wunschstufe und „Stufe 4 bei aktivem PTC“ sind aus „Betrieb“ hierher gezogen. Eigene CO₂- und Feuchtesensoren stehen als Tabelle je Raum, am Handy als Block je Raum. Die Optionen der Integration werden angezeigt und dort geändert; ohne Administratorrechte gibt es keine Links zur Integration. Die Links zur Integration öffnen immer in einem eigenen Tab. „Hilfe und Info“ lädt für Administratoren das Diagnose-Paket direkt herunter.
  - **Darstellung:** Farbschemas Ozean (Standard), Wald und Graphit statt der Farben des Home-Assistant-Themes, dazu „Wie Home Assistant“, Hell oder Dunkel und die Schriftgröße Klein, Normal oder Groß. Die Wahl unter „Einstellungen → Darstellung“ gilt je Home-Assistant-Benutzer; die Dashboard-Karte folgt weiter dem Theme.
  - **Handy:** Statt des breiten Anlagenschemas zwei Luftwege mit vier Temperaturen, das ganze Schema öffnet in einem Dialog. Die Ansichten scrollen nicht mehr seitwärts, die Bedienziele sind größer.
- **Anlagenschema (Panel und Karte):** Der Gerätefilter steht am Anfang von Frisch- und Abluft, mit den Resttagen, in Warnfarbe, wenn er fällig wird. Die Vorwärmung sitzt jetzt hinter dem Zuluft-Lüfter.

**Behoben**
- **Kontrast (Panel und Karte):** Farbige Schrift ist in Hell und Dunkel besser lesbar (vorher teils 2,25:1). Ringe, Icons und getönte Flächen behalten ihre Farben.
- **Sichere Bedienung (Panel und Karte):** Mehrere Fälle behoben, in denen Klicks oder Ziehen das falsche Ziel trafen oder nichts bewirkten.
  - **Klick während einer Aktualisierung:** Ändert sich eine Schaltfläche zwischen Drücken und Loslassen (z. B. weil sich die Raumliste neu sortiert), wird der Klick verworfen. Bisher konnte er den Sollwert eines anderen Raums ändern.
  - **Raumfilter „Abweichung“:** Beim Verstellen des Sollwerts bleiben die Räume an ihrem Platz und werden erst kurz nach der letzten Eingabe und dem Schreiben neu sortiert. Bisher konnte ein zweites Tippen an derselben Stelle einen anderen Raum verstellen.
  - **Ring im Raum-Dialog:** Wird der Dialog beim Ziehen mit Esc geschlossen, endet das Ziehen. Bisher konnte die nächste Mausbewegung den höchsten Sollwert schreiben.
  - **Stoßlüften ohne Timer:** „Starten“ startet auch dann, wenn die Lüfterstufe nach einem früheren Stoßlüften anders geändert wurde. Bisher stellte es stattdessen die damalige Stufe ein.
  - **Während eines Schreibvorgangs:** Raumkarten und andere Elemente, die nichts schreiben, bleiben bedienbar; weitere Sollwerte werden danach geschrieben.
- **Räume ohne Daten:** Ein nicht erreichbarer Raum oder einer ohne Ist- oder Sollwert zeigt im Panel grau „Keine Daten“ statt grün „Im Soll“.
- **Wunschstufe:** Eine von Hand gewählte Wunschstufe bleibt stehen. Bisher wurde sie bei stehender Wärmepumpe nach wenigen Sekunden durch die aktuelle Lüfterstufe überschrieben. Gelernt wird jetzt nur noch, wenn sich die Lüfterstufe ändert.

## 2.6.7 – 2026-12-14

**Geändert**
- **Anlagenschema neu gestaltet:** Der Wärmetauscher ist ein Sechseck mit Lamellen, die Rückwärmzahl sitzt darin als Ring. Größere Temperaturkacheln, Register mit Lamellen, neue Ventilatoren und Ventile, Leitungen als Rohre. Die einfache Ansicht „Luftwege“ nutzt dieselbe Sechseckform.

**Neu**
- **Sensoren „Abtauung“ und „Vorwärmung aktiv“:** Zwei Binärsensoren für Verlauf und Automationen. Die Anlage meldet beides nicht, deshalb werden sie aus Bypass, Kompressor, Zuluftventilator und Temperaturen abgeleitet.
- **Anlagenschema:** Eine Leitung mit Ventil verbindet den Kompressor mit dem Vorwärmregister: fließend, solange die Vorwärmung läuft, sonst grau gestrichelt. Sie ist vereinfacht; wo im Kältekreis die Wärme abzweigt, ist nicht bekannt.

**Behoben**
- **Stoßlüften und PTC:** „Lüfterstufe 4 bei aktivem PTC“ zeigt sich nicht mehr als Stoßlüften. Der Schalter und die Karte bleiben aus; ein selbst gestartetes Stoßlüften läuft wie gewohnt.
- **Bypass im Anlagenschema:** Bei offenem Bypass wird jetzt die Abluft um den Wärmetauscher geführt, nicht mehr die Frischluft (so beschreibt es die Zulassung Z-51.3-342).

## 2.6.6 – 2026-12-10

**Neu**
- **Warmwasser in der Dashboard-Karte:** Neuer Bereich `hotwater` (in den Voreinstellungen `standard` und `all`, im Layout `tabs` als eigener Tab „Warmwasser“). Er zeigt Wassertemperatur mit Zustand und Programm, die Skala mit den drei Sollwerten, Soll-Stepper für Minimum, Normal und PV, die Programme der letzten 24 Stunden und den Schalter der Regelung (Automatik oder Probelauf). Ohne angelegte Trinkwasser-Wärmepumpe erscheint der Bereich nicht. Er ist im Karten-Editor wählbar.

**Geändert**
- **Karte anpassbar:** Eine eigene Liste `sections` behält jetzt ihre Reihenfolge, im Karten-Editor per Ziehen sortierbar (bisher feste Reihenfolge). Neue Optionen, alle auch im Editor unter „Anzeige“ bzw. „Inhalt der Bereiche“: `title`, `show_state` (Kopf ohne Zustand und Chips), `show_alerts`, `overview_tiles` (welche Kennzahlen im Überblick, in welcher Reihenfolge), `default_tab` (Start-Tab im Layout `tabs`), `history_range` (Zeitraum des Verlaufs beim Laden), `rooms` (nur bestimmte Räume, in eigener Reihenfolge) und `rooms_view` (Kacheln oder Liste).
- **Inhalt der Bereiche wählbar:** Im Editor unter „Inhalt der Bereiche“ (und im YAML): `operation_items` (welche Elemente die Bedienung zeigt), `merge_operation` (Bedienung als eigene Karte statt unter dem Überblick), `schema_view` (Anlagenschema immer einfach oder immer vollständig statt nach Breite), `history_metric` und `history_metrics` (Startkurve und angebotene Kurven im Verlauf), `hotwater` (nur bestimmte Warmwasser-Wärmepumpen) und `hotwater_items` (Skala, Sollwerte, Tagesband, Regelungsschalter). Ohne die Optionen bleibt alles wie bisher.
- **Reihenfolge im Layout Tabs:** Innerhalb eines Tabs folgen die Bereiche jetzt der eigenen Reihenfolge. So steht z. B. die Bedienung (Betriebsart, Lüfterstufe) über den Kennzahlen, wenn `operation` vor `overview` steht. Die Tabs selbst und ihre Namen bleiben gleich. Trennlinie und Abstände folgen der Reihenfolge; in schmalen Karten füllt eine einzelne letzte Kennzahl (z. B. PTC) ihre Zeile. Ohne Kennzahlen (`overview_tiles: []`) bleibt keine leere Zeile mit Trennlinie.
- **Karten ohne Daten:** Sind die gewählten Bereiche leer (z. B. nur `hotwater` ohne Wärmepumpe), zeigt die Karte einen Hinweis statt nichts.
- **Soll-Stepper (Karte und Panel):** Die Knöpfe heißen „Minimum senken“, „PV-Betrieb erhöhen“ usw. statt nur „−“ und „+“.

**Behoben**
- **Falsche Geräte-ID:** Eine Karte mit einer `device_id`, die keine Anlage der Integration ist, meldet das jetzt, statt „Keine Räume konfiguriert“ zu zeigen.
- **Kontrast:** Grüne, gelbe und rote Chips und die Meldungsbanner erreichen in Hell und Dunkel mindestens WCAG AA (4,5:1); der Text mischt die Signalfarbe mit der Textfarbe des Themes.
- **Tabs der Karte:** vollständige Tab-Semantik (Tabpanel, `aria-controls`, nur der aktive Tab in der Tab-Reihenfolge), Pfeiltasten, Pos1 und Ende wechseln den Tab (auch im Panel).
- **Karten-Editor:** Die Voreinstellung, das Layout und die Außenseite lassen sich nicht mehr leeren (bisher löschte das Leeren der Voreinstellung eine eigene Bereichsliste). Im Feld „Reihenfolge“ entfernt ein Klick auf das X keinen Bereich mehr, ein- und ausgeblendet wird über die Häkchen. Hilfetexte für Reihenfolge, Räume, Start-Tab und Kopf. Fremde Einträge im YAML der Karte bleiben unverändert.
- **Raumauswahl (`rooms`):** wirkt nur noch auf den Bereich Räume; PTC-Zeile, Hinweise und die CO₂-/Feuchtekurven im Verlauf zählen weiter alle Räume. Findet kein Name einen Raum, sagt die Karte das, statt „Keine Räume konfiguriert“ zu zeigen.
- **Kartenhöhe:** Im Layout `tabs` meldet die Karte eine passendere Höhe an Home Assistant.
- **Leistung im Layout `tabs`:** Nur der offene Tab wird gezeichnet; verdeckte Tabs bauen keine Diagramme mehr und laden keinen Verlauf. Zeigt die Karte den Verlauf, wird sie wie das Panel höchstens alle 3 Sekunden neu gezeichnet.

## 2.6.5 – 2026-12-06

**Geändert**
- **Warmwasser-Zustand:** Der Chip der Speicher-Karte und der Chip in der Panel-Kopfzeile nennen jetzt den aktuellen Zustand der Warmwasser-Wärmepumpe zusammen mit dem Programm („Heizt · Normal“, „Pausiert · PV“, „Soll erreicht“, „Wartet“, „Nacht“, „Problem“). Auch die Kachel „Warmwasser“ in der Übersicht zeigt den Zustand als letzte Zeile. Der Tooltip erklärt die Entscheidung der Steuerung. Bisher stand dort nur das Programm („Normal“), das nicht sagt, ob die Wärmepumpe läuft.
- **Rückwärmzahl bei aktiver Vorwärmung:** Die Frischluft wird über die Wärmepumpe vorgewärmt (Magnetventil, nicht auslesbar). Bisher sprang die Rückwärmzahl mit dem Ventil zwischen etwa 80 und 45 %. Die Vorwärmung gilt als aktiv, wenn „Temperatur nach Vorwärmer“ mindestens 5 K über der Frischluft liegt; dann rechnet die Rückwärmzahl mit Frischluft plus 80 % dieses Anstiegs als Eintritt in den Wärmetauscher (Erfahrungswert aus 24 Stunden Messdaten). Gilt für Sensor, Karte/Panel und den 24-Stunden-Verlauf.
- **Anlagenschema:** Das Heizregister der Vorwärmung leuchtet mit dem Anstieg („+14,6 K“), solange die Vorwärmung aktiv ist, sonst ist es grau gestrichelt. Der Tooltip erklärt die Erkennung.
- **Bypass und Abtauung:** „Bypass aktiv“ ist ein Signal für zwei Dinge: den Sommerbypass und das Abtauventil (nicht auslesbar, öffnet den Bypass mit). Ist der Bypass offen, die Wärmepumpe heizt und die Frischluft liegt unter 10 °C, zeigt das Schema „Abtauung“ (abgeleitet, Tooltip erklärt es): die Luft läuft wie normal durch den Tauscher. Sonst bleibt es der Sommerbypass mit dem Weg am Tauscher vorbei. Fehlt das Wärmepumpen-Signal oder die Frischlufttemperatur, steht neutral „Bypass aktiv“. Gilt in Schema, Kachel „Rückwärmzahl“, Hinweisen und Verlaufslegende. Die Rückwärmzahl bleibt bei aktivem Bypass leer.

**Behoben**
- **Status-Zeile und Verlaufsband** nennen die Abtauung wie Schema und Kachel („Abtauung“ statt „Bypass offen“).
- **Tooltip der Rückwärmzahl** nennt jetzt die tatsächliche Formel.
- **Verlauf:** Ein fehlgeschlagener Neuladen-Versuch ersetzt die gezeigten Daten nicht mehr durch „keine Daten“. Die Rückwärmzahl-Kurve wird wie Sensor und Kachel auf 0–100 % begrenzt. Der Tooltip bei Stufenkurven (Leistung, PTC) zeigt den gehaltenen Wert statt des nächsten Messpunkts.
- **Verlaufskurven** laufen bis zum Rand des Zeitraums. Vorher endeten Werte, die sich länger nicht geändert hatten (zum Beispiel PTC 0 W), mitten im Diagramm. Der Mittelwert (Ø) unter den Diagrammen zählt jeden Wert so lange, wie er galt.
- **Warmwasser-Wärmepumpe, weitere Korrekturen:** Ein gezogener Schieberegler (Sollwerte, Hysterese) speichert einmal statt bei jedem Schritt (schont SD-Karten). Ein PV-Sensor in kW oder MW wird in Watt gerechnet, die Schwelle steht in Watt (vorher startete der PV-Betrieb nie). Die Sollwerte behalten ihre Reihenfolge Minimum ≤ Normal ≤ PV; eine Änderung, die sie verletzt, wird mit einer Fehlermeldung abgelehnt. Ein nicht erreichbarer Freigabe-Schalter erzeugt eine Warnung im Log statt einer pro Minute. Der Blueprint schreibt Schalter und Programm nur noch, wenn sie vom gewünschten Zustand abweichen, und rechnet kW ebenfalls um.
- **Einrichtung und Optionen:** Die Felder Anzahl Räume, CO₂- und Feuchtesensoren, Abfrageintervall und „Kühlen verfügbar“ haben jetzt Erklärungen, auch dass weniger Sensoren oder „Kühlen verfügbar: Nein“ Entitäten samt Verlauf entfernen. Der Options-Schritt heißt „Einstellungen“ statt „Räume und Abfrage“.
- **Statistik- und Diagnose-Sensoren** (Laufzeit, Starts, Filtertage, „Letzter Schreibfehler“, „Schreibstatus“) bleiben bei Verbindungsausfall verfügbar. Der letzte Schreibfehler verschwand sonst genau dann, wenn er den Ausfall erklären sollte.
- **Raumsollwert:** Halbe Grade werden immer aufgerundet (bisher rundete 20,5 auf 20 und 21,5 auf 22).
- **Bedienung per Tastatur und Screenreader:** Alle Schalter haben einen Namen, und in einem geöffneten Raum-Dialog bleibt der Fokus beim Tabben im Dialog.
- **Verlauf:** Ein fehlgeschlagenes Laden meldet „konnte nicht geladen werden“ statt „keine Daten“. Änderungen der PTC- und Raumsensor-Optionen wirken sofort statt nach bis zu 5 Minuten. Im Verlauf-Tab zeichnen sich die Diagramme bei Live-Werten höchstens alle 3 Sekunden neu.
- **Karte mit mehreren Anlagen:** Im Karten-Editor lässt sich unter „Erweitert“ die Anlage wählen. Das Panel zeigt weiter die erste Anlage.
- **PTC-Lüfter-Boost nach Neustart:** Der Boost merkt sich, dass er vom PTC-Betrieb gestartet wurde. Nach einem Neustart oder Neuladen endet er wieder mit dem PTC-Betrieb statt erst nach bis zu 30 Minuten über den Timer.
- **Räume und Bereiche:** Eine in den Optionen geänderte Home-Assistant-Area wird auf den Raum übertragen, solange niemand das Gerät von Hand verschoben hat. Von Hand gesetzte Areas bleiben unangetastet.
- **Boost-Start:** Wird der Start zwischen „Lüfterautomatik aus“ und „Stufe 4“ abgebrochen (Neuladen der Integration, Herunterfahren), schaltet die Integration die Automatik wieder ein. Vorher konnte sie ohne gespeicherten Boost dauerhaft aus bleiben.
- **Boost mit Stufenwechsel:** Die Rückkehrstufe wird erst nach bestätigtem Schreiben gemerkt oder gelöscht (bei einem Fehler blieb die Anlage auf Stufe 4). Karte und Panel laden sie gleich.
- **Schalter:** Nach einem fehlgeschlagenen Schreibzugriff zeigt der Schalter wieder den echten Zustand.
- **CO2-Blueprint:** Pendelt der CO2-Wert um die Schwelle, wird die vorherige Betriebsart nur einmal gesichert. Vorher konnte ein zweiter Snapshot „Comfort“ als vorherige Betriebsart speichern, und die Anlage blieb dauerhaft in Comfort.
- **Warmwasser-Wärmepumpe (Regler und Blueprint):** Die Mindestlauf- und Pausenzeit hält nur das Schalten des Hauptschalters zurück, nicht mehr das Ende der PV-Freigabe. Vorher konnte das höhere PV-Soll bis zu 120 Minuten aus dem Netz weiterlaufen, auch unter der Frostgrenze. Fehlt nur der PV-Messwert (zum Beispiel nach einem Neustart), endet der PV-Betrieb erst nach der Karenzzeit von 3 Minuten. Der Blueprint kennt jetzt dieselbe Karenzzeit auch für den Ausfall von Wassersensor und Sollwerten.

## 2.6.4 – 2026-12-01

**Behoben**
- **Warmwasser-Wärmepumpe (TWWP), Home Assistant 2026.9 und 2026.10:** Der Wasserheizer wurde dort nicht angelegt (`AttributeError`), und im Panel fehlte der Tab „Warmwasser“. Die Entität nutzt die native Temperatur-Schnittstelle jetzt nur dort, wo Home Assistant sie kennt (ab 2026.11), wie schon die Raum-Klimaentitäten.
- **PTC-Freigabe:** Hinkt die Rückmeldung (Register 302) einem Schreibzugriff hinterher, ging beim nächsten Raum das Freigabe-Bit des vorherigen Raums verloren. Die gesendete Maske bleibt jetzt maßgeblich, bis die Anlage sie meldet oder der Schreibzugriff ein Ergebnis hat.
- **TWWP-Regler:** Ein Sensor oder Sollwert, der kurz fehlt (typisch direkt nach dem Start von Home Assistant), löst den Failsafe erst nach 180 Sekunden aus. Bis dahin bleiben Programm und Schalter unverändert. Der Regler speichert seinen Zustand nur noch bei Änderungen statt jede Minute.
- **Lüfterstufen-Merker:** Nach einem Stoßlüften lernt er die Zwischenstufen beim schrittweisen Herunterfahren nicht mehr als Wunschstufe. Eine bewusst gewählte Lüfterstufe (Eco-Modus, Automatik aus) wird zur Wunschstufe, damit z. B. die Nachtabsenkung einen Wärmepumpenlauf übersteht. Die Wunschstufe kennt jetzt auch „Aus“.
- **TWWP-Schalter:** Der Dienst `start_boost` liefert auf dem Schalter „Steuerung aktiv“ die übersetzte Fehlermeldung statt eines `AttributeError`.
- **Verbindungsabbruch:** `ModbusConnectionError` (verlorene Verbindung) wird beim Abfragen wie ein Timeout behandelt; die Abfrage bricht früh ab, statt pro Block einen Timeout abzuwarten.
- **Raum-Klimaentitäten:** `climate.turn_on` und `climate.turn_off` funktionieren (schalten die PTC-Freigabe des Raums).
- **Entfernen und Neuladen:** Reparatur-Meldungen der Integration werden beim Entfernen gelöscht; der Stoßlüft-Zustand wird beim Entladen sofort gespeichert. Gibt die Integration das Beenden des Stoßlüftens nach mehreren Versuchen auf, erscheint eine Reparatur-Meldung statt nur eines Log-Eintrags.
- **Einrichtung:** Das TWWP-Formular lehnt denselben Schalter für normale und PV-Freigabe sowie „Nacht unterhalb“ über „Tag oberhalb“ ab. Der TCP-Host wird ohne umgebende Leerzeichen gespeichert.
- **Panel und Karte:** Bei mehreren Diagrammen (z. B. zwei Warmwasser-Wärmepumpen) hat jedes sein eigenes Fadenkreuz und seinen Tooltip. Entity-IDs aus der Karten-Konfiguration werden in Attributen HTML-escaped.
- **Blueprints:** Die CO₂-Intensivlüftung stellt die vorherige Betriebsart auch dann wieder her, wenn die Intensivlüftung nicht eingeschaltet werden konnte. Die Nachtabsenkung reagiert zusätzlich, wenn die Lüfter-Automatik ausgeschaltet wird oder die Stufen-Auswahl wieder verfügbar ist, und prüft, dass die gewählte Betriebsart-Entität die richtige ist.

## 2.6.3 – 2026-11-30

**Behoben**
- **Warmwasser-Wärmepumpe (TWWP):** Die Geräte werden über `via_device_id` statt des veralteten `via_device` mit dem zentralen Gerät verknüpft. Die Deprecation-Warnung von Home Assistant beim Anlegen der TWWP-Entitäten entfällt.
- **Raum-Klimaentitäten:** Auf Home Assistant mit der nativen Temperatur-Schnittstelle nutzt `ProxonRoomClimate` `native_current_temperature`, `native_target_temperature` und `_attr_native_temperature_unit`; die Deprecation-Warnung (ab 2027.11) entfällt. Ältere Versionen (ab 2026.9.0) behalten die bisherige Schnittstelle.
- **Schreibstatus:** Die Anlage senkt die Lüfterstufe schrittweise (eine Stufe alle ein bis zwei Minuten). Der Schreibtracker wertete das bisher nach 30 s als „nicht übernommen" (Warnung „Register 307: sent 1, the unit still reports 2"). Die Frist beginnt jetzt neu, sobald sich der gemeldete Wert ändert (höchstens 5 Minuten insgesamt); nur ein Wert, der stehen bleibt, gilt als nicht übernommen.

## 2.6.2 – 2026-11-27

**Behoben**
- **Karte:** Der Karten-Titel (`title`) wird jetzt im Kopf HTML-escaped, Sonderzeichen wie `<` oder Anführungszeichen werden nicht mehr als Markup interpretiert.

## 2.6.1 – 2026-11-26

**Behoben**
- **Panel – mobile Ansicht:** Die Tab-Leiste am unteren Rand war auf dem Handy über die ganze Bildschirmhöhe gestreckt und verdeckte den Inhalt. Sie ist wieder nur so hoch wie die Tabs.

## 2.6.0 – 2026-11-23

**Neu**
- Verlauf „alles in einem“: Phasen mit laufender PTC-Zusatzheizung werden als farbiges Band hinterlegt (Legende „PTC läuft“).
- Verlauf: Leistungs-Kurven (Leistung, PTC-Leistung) werden als Treppe gezeichnet. Ein Sensor, der nur bei Änderung meldet, ergab zuvor eine schräge Rampe statt der gehaltenen 0-W-Linie.
- Mobile Feinschliff: Referenz-Labels und Zeitachse der Charts ohne Überdeckung, größere Touch-Ziele auf Touchgeräten, Tab-Leiste bleibt im Querformat oben stehen, „OK“ in der Status-Liste rechtsbündig, Legenden mit engerem Zeilenabstand, Messpunkt-Beschriftung im Gerätebild mit Abstand zum Rand.
- Mobile Ansicht überarbeitet: Messwerte-Tabelle der Charts mit eigener Namenszeile, Raumkarten/-liste/-vergleich ohne Überlauf bei 320 px, Anlagenschema und Luftwege seitlich wischbar statt winzig, Warmwasser-Sollwerte als große Zeilen-Stepper, Kennzahl-Kacheln zweispaltig, Kopfzeile und Umschalter der Räume angepasst.
- **Panel – Warmwasser, Gerätebild:** Das Gerät sieht mehr nach einer Warmwasser-Wärmepumpe aus: Lüftereinheit mit Ring und fünf Flügeln, Lüftungsschlitze, Füße und Schatten. Das Wasser hat einen Farbverlauf mit Wellenlinie an der Oberfläche und Glanzstreifen, beim Heizen steigen Bläschen auf. Der Messwert steht auf einem hellen Feld und ist so auf jeder Wasserfarbe lesbar.
- **Panel – Warmwasser, Verlauf:** Der Chart ist höher (420 statt 300 px), in „Alle“ und bei einzelnen Messwerten gleich.
- **Panel – Verlauf, „Alle“:** Die Spuren sind höher (Luft und Kältekreis 150 px, Antriebe 130, Leistung 110, Rückwärmzahl und PTC 100) und größere Abstände. Die Kurven sind ruhiger: ein gleitender Mittelwert über rund 20 Minuten glättet das Sägezahnmuster (die Tabelle darunter zeigt weiter die echten Werte), die Linien sind dünner und die Wärmepumpen-Bänder und Gitterlinien blasser.
- **Panel – Warmwasser, Speicherbild:** Links vom Gerät sitzt wieder eine kleine Sonne mit Pfeil (hell und laufend, solange PV-Strom da ist), nachts ein kleiner Mond ohne Pfeil. Der Mond oben am Gerät entfällt, die Beschriftungen der Sollwerte rechts sind kleiner.
- **Panel – Warmwasser, Karte „Speicher“:** Das Bild zeigt nur noch das Gerät mit den Sollwert-Marken, größer und ohne die schwebende Sonne oder den Mond samt Pfeil. Die PV-Leistung steht als eigene Kachel daneben (Sonne am Tag, Mond in der Nacht). Alle Kacheln haben ein Symbol und die Farbe ihres Zustands, wie die Kennzahlen. Die Außentemperatur und der Messwert im Gerät überlappen die Trennlinie nicht mehr.
- **Panel – Kennzahlen:** Die 24-Stunden-Kurve läuft jetzt über die ganze Breite der Kachel (unter Symbol und Wert, am unteren Rand) und ist dünner (1,2 statt 1,6 px). Der Balken oben ist etwas schmaler.
- **Betriebsart und Lüfterstufe:** Die gewählte Betriebsart ist in der Farbe des Modus getönt und umrandet (Winter blau, Komfort grün, Ofen rot), die gewählte Lüfterstufe voll gefüllt. Die Felder sind etwas größer, haben mehr Abstand, und beim Überfahren färbt sich der Hintergrund leicht.
- **Wunschstufe:** Die gemerkte Stufe ist ein kleiner, neutraler Umschalter (nur Ziffern) rechts in einer Zeile. Er ist nicht mehr blau und nicht mehr so groß wie die Betriebsstufe, damit man beide nicht verwechselt.
- **Panel – Diagnose, Messwerte:** Die drei Gruppen (Luft, Kältekreis, Antriebe) sind jetzt eigene getönte Felder mit farbigem Symbol, Balken oben und gleicher Höhe; die Werte sind kräftiger, und die Zeile hebt sich beim Überfahren ab.
- **Panel – Diagnose, Laufzeit und Starts:** Die Werte stehen jetzt als Kacheln wie die Kennzahlen (Symbol, Name, großer Wert) statt als Zeilen mit Trennlinien nebeneinander.
- **Panel – Kennzahlen:** Die Kacheln heben sich jetzt auch im Panel ab (vorher überschrieb eine Panel-Regel den Stil): leicht in der Farbe der Kennzahl getönt, mit farbigem Rahmen, Balken oben und farbigem Schatten.
- **Panel – Warmwasser, Speicherbild:** In der Nacht zeigt das Bild einen Mond statt der Sonne und keinen PV-Pfeil. Das Gerät ist kontrastreicher: dunkler Lüfter und Gehäuse, kräftigere Wasserfüllung, größere Außentemperatur; der Glanzstreifen hinter dem Messpunkt entfällt.
- **Panel – Kennzahlen und Diagnose:** Alle Kennzahlen-Kacheln sind gleich hoch, haben einen Rahmen, einen Schatten und oben einen Balken in der Farbe der Kennzahl. In der Diagnose steht der Bypass als eigene Zeile mit etwas mehr Abstand statt als Zusatzzeile unter „Systemfehler“.
- **Panel – Warmwasser, neues Layout:** Eine Statusleiste über die ganze Breite zeigt die Entscheidung der Regelung groß und farbig (Nacht indigo, Normalbetrieb orange, PV grün) mit einem 24-Stunden-Balken der Programmphasen und der Marke „jetzt“. Der Verlauf nutzt die volle Breite, Hauptbild und Regelung stehen darüber nebeneinander. Das Speicherbild ist größer: dicke Sonnenstrahlen, größere Beschriftung der Sollwerte und ein Mond am Gerät in der Nacht. Der Knopf „Messwerte“ ist jetzt eine Pille wie die übrigen Knöpfe.
- **Schalter „Lüfterstufe 4 bei aktivem PTC“:** Ist er an (Standard: aus) und ein PTC-Element eines Raums heizt, läuft die Lüftung auf Stufe 4 (bei Geräten mit Intensivlüftung als Intensivlüftung). Zwei Abfragen ohne aktives PTC später geht sie auf Stufe und Automatik von vorher zurück. Ein selbst gestartetes Stoßlüften bleibt unberührt. Der Schalter steht auch im Panel in der Karte Betrieb.

**Geändert**
- **Panel – Warmwasser, Status:** Liegt das Wasser im Schaltabstand, zeigt die Statusleiste statt „Nichts zu tun“ jetzt „Heizt weiter“ (bis zur oberen Grenze) bzw. „Pausiert“ (mit der Temperatur, ab der es wieder startet), je nachdem ob die Wärmepumpe läuft. Der PV-Status „Zu kalt“ heißt „PV gesperrt: zu kalt draußen“.

**Korrigiert**
- **Schreiben:** Bestätigt das Gerät einen geschriebenen Wert (zum Beispiel die Raum-Solltemperatur) nach den 2 Sekunden Wartezeit noch nicht, wird nach 3, 6 und 10 Sekunden erneut gelesen, bis er bestätigt ist. Der Wert sprang zuvor kurz auf den alten zurück und stimmte erst nach dem nächsten Abruf (bis 30 s).
- **Panel und Dashboard-Karte:** Die Frontend-Dateien werden unter einem Pfad mit Versionsnummer und Datei-Hash ausgeliefert. Nach einer Änderung ohne neue Versionsnummer zeigte der Browser sonst weiter die alte Oberfläche aus dem Cache, auch nach „Neu laden“.

## 2.5.0 – 2026-11-22

**Neu**
- **Panel – Warmwasser, Karte „Regelung“:** Die Karten „Betrieb“ und „Sollwerte“ sind zu einer Karte zusammengeführt. Oben der Schalter (Automatik oder Probelauf), darunter in Klartext, was die Regelung entschieden hat und warum (z. B. „Nachtruhe · Wärmepumpe gesperrt – heizt erst wieder, wenn das Wasser unter 42° fällt“), mit PV-Status und Zeitpunkt. Die Skala der Schaltschwellen ist jetzt HTML mit gut lesbarer Schrift, Marken ohne Überlappung, „Soll erreicht“ in Grün und einer einzeiligen Legende. Minimum, Normal und PV stellt man direkt darunter ein (Kacheln mit Plus und Minus), der Schaltabstand steht in einer ruhigen Zeile mit „Ändern“. Im breiten Layout stehen Hauptbild und Verlauf links, die Regelung rechts; keine Karte wird mehr gestreckt.
- **Panel – Raum-Popup:** Die Temperaturkurve ist dünner (feste 1,5 px statt einer mit der Breite wachsenden Linie).
- **Dashboard-Karte – Raum-Popup:** Eine Raum-Kachel (oder Listenzeile) öffnet die Details jetzt als Popup, am Handy als Sheet zum Wegwischen, statt sie unter der Liste einzublenden. Der Fokus kehrt beim Schließen (Escape, Kreuz, Tipp daneben) zur Kachel zurück.
- **Panel – Raumkarten immer gleich groß:** Die Karten behalten ihre Größe, egal wie viele ein Filter übrig lässt (eine einzelne Karte wird nicht mehr über die ganze Breite gezogen), und alle Reihen sind gleich hoch. Die Kacheln der Dashboard-Karte ebenso. In schmalen Karten entfällt das Symbol „Details“, damit der Raumname nicht abgeschnitten wird.
- **Dashboard-Karte – Raum-Kacheln:** Die Kacheln heben sich deutlich ab (kräftiger Rahmen und Schatten, dicker farbiger Balken oben, Farbton und eingefärbte Temperatur nach Zustand, Hover-Effekt, die gewählte Kachel mit Rahmen). Läuft das PTC-Element, ist die Kachel korallenfarben; der doppelte PTC-Chip entfällt. In der Listenansicht trägt jede Zeile einen farbigen Streifen.
- **Panel – Raumkarten:** Die ganze Karte öffnet jetzt das Detail-Popup (Chips, Ring-Wert, Plus/Minus und Regler behalten ihre eigene Funktion). Die Karten heben sich ab: mit Rahmen und Schatten, einem farbigen Balken oben und einem leichten Farbton nach Zustand (heizt, im Soll, kühler, wärmer) und einem Hover-Effekt.
- **Dashboard-Karte mit Tabs:** Neue Option `layout: tabs` (im Editor „Darstellung“). Eine Karte mit Kopf (Zustand, Betriebsart, Lüfterstufe) und den Tabs Überblick, Räume, Wartung und Verlauf; die Tabs ergeben sich aus den gewählten Bereichen, in schmalen Karten zeigt die Leiste nur Symbole. Neue Testseite `tests/browser/card.html` für die Karte (`?cfg={...}&w=380`).
- **Dashboard-Karte neu geordnet:** Neuer Bereich **Überblick** (Zustand der Anlage, Betriebsart, Lüfterstufe, Zuluft, Abluft, Frischluft, Leistung, PTC) teilt sich eine Karte mit der **Bedienung** (Betriebsart, Lüfterstufe, Stoßlüften, Kühlungsfreigabe). Aus 15 Bereichen werden 9 in fester Reihenfolge; die alten Namen (`heatpump`, `kpi`, `mode`, `fan`, `quick`, `air`) gelten weiter und werden umgesetzt. Neue Option `preset` (`compact`, `standard`, `all`); neue Karten starten mit „Standard“. Meldungen stehen immer oben. Das Anlagenschema fällt in schmalen Karten auf die einfache Ansicht zurück, die Räume zeigen eine PTC-Zeile. Der Editor gruppiert die Bereiche (Bedienen, Anlage, Details), „Erweitert“ ist eingeklappt.
- **Dashboard-Karte aufgeräumt:** Die Karte zeigt jetzt wieder ihre eigene Status-Karte (Filteralter, Frist bis zur Zwangsabschaltung, Knopf „Filter getauscht“) statt der des Panels. Tote Sprünge zu Panel-Reitern sind entfernt. Der Kältekreis heißt „Kältekreis und Antriebe“ und zeigt Kompressor- und Ventilator-Drehzahlen statt der Außentemperatur. Der Editor zeigt „Meldungen“ statt des rohen Schlüssels `alerts`, die älteren Bereiche `mode`, `fan`, `quick` und `air` nur noch, wenn eine Karte sie nutzt, und keine Sensor- und Drehzahlfelder mehr: Sensoren kommen aus den Optionen der Integration (im YAML weiter überschreibbar).
- **Panel – Werte anklickbar:** CO₂, Feuchte und PTC-Chip der Raumkarten, die Ist-Temperatur im Ring, die Messwerte in der Diagnose und die Kacheln der Räume-Zusammenfassung öffnen den Dialog der zugehörigen Entität (Verlauf, Einstellungen). Dazu kommen die Werte im Schema der Übersicht (Temperaturen, Drehzahlen, Rückwärmzahl), die Drehzahlen in der Karte Betrieb, die Status-Karten in Übersicht und Diagnose, die Hinweise sowie die Werte im Warmwasser-Bild (PV, Leistung, Wassertemperatur, Außentemperatur). Auch die Dashboard-Karte verlinkt ihre Werte (Luft-Schema, Wärmepumpe, Kältekreis, Status, Kennzahlen, Raum-Detail). In der Listenansicht öffnet weiter die ganze Zeile die Details.
- **PTC-Elemente: Leistung und Verbrauch.** In den Optionen lassen sich ein Leistungssensor und ein Energiezähler für alle PTC-Elemente zusammen wählen (eigene Sensoren, z. B. von einem Shelly). Das Panel zeigt sie in der **Übersicht** (Kachel PTC mit Kurve und „x von y Räumen heizen“, sie ersetzt die Kachel Kompressor, solange ein PTC-Leistungssensor gewählt ist), in der **Diagnose** (Zeile PTC-Zusatzheizung mit einem Segment je Raum, dazu PTC-Verbrauch heute und gesamt), im **Verlauf** (Chip PTC, Spur in „Alle“ und Balken-Karte PTC-Verbrauch) und als Kacheln in der Räume-Zusammenfassung (Wh, kWh und MWh sind möglich). Die Kacheln der Kennzahlen stehen jetzt paarweise: Zuluft und Außen, Rückwärmzahl und Leistung, PTC und Warmwasser. Das Gerät selbst liefert dafür keine Werte.
- **Panel – Raum-Popup am Smartphone:** Lässt sich am Griff oder an der Kopfzeile nach unten wischen, um es zu schließen.
- **Panel – Verlauf:** Neue Ansichten **Alle** (Luft, Rückwärmzahl, Kältekreis, Antriebe und Leistung als Spuren auf einer gemeinsamen Zeitachse, mit Laufbändern und Bypass-Phasen), **Kältekreis** (die sechs Temperaturen, die Kompressor-Temperatur startet ausgeblendet) und **Antriebe** (Kompressor, Zu- und Abluft in rpm). „Alle“ ist voreingestellt und ersetzt den Chip „Kompressor“.
- **Panel – Tabelle unter den Charts:** Einheitlich mit **Jetzt**, Min, Max und Ø (der Jetzt-Wert kommt vom aktuellen Sensor). Ein Klick auf eine Zeile blendet die Kurve aus, die Skala passt sich an. Die Tabelle lässt sich einklappen; dann bleiben die Kurvennamen als Schalter.
- **Panel – Kennzahlen:** Neue Kachel **Kompressor** (Drehzahl mit 24‑Stunden-Kurve, öffnet im Verlauf die Antriebe). Das Raster ist 3 × 2 und mobil 2 × 3.

**Geändert**
- **Panel – Warmwasser:** Die Schaltschwellen stehen jetzt in der Karte Betrieb, die Sollwerte unter dem Speicher. Der Speicher ist höher, der Füllstand folgt der Wassertemperatur, und die drei Sollwerte sind als Marken an der Kante eingezeichnet.
- **Panel – Charts:** Alle Linien-Charts sind gleich hoch (300 px), die Balken-Charts etwas höher als bisher. Die Spalte Σ (kWh) unter den Charts entfällt, die Energie steht in der Energie-Karte.
- **Panel – Status und Wartung:** Der Gerätefilter steht direkt nach dem Systemfehler.

**Korrigiert**
- Beschriftungen von Referenzlinien (zum Beispiel „Soll 53°“ und „Soll PV 60°“) überlagern sich nicht mehr.
- Eine flache Kurve bekommt eine lesbare Achse statt dreimal desselben Wertes.

## 2.4.3 – 2026-11-20

**Korrigiert**
- Der Sensor „Heizt“ der Warmwasser-Wärmepumpe lief mit einem Listener außerhalb des Event-Loops und warf bei jeder Leistungsänderung einen Fehler. Er aktualisiert sich jetzt sofort.

## 2.4.2 – 2026-11-18

**Geändert**
- **Panel – Kennzahlen:** Alle Kacheln haben eine 24‑Stunden-Kurve (Zuluft, Rückwärmzahl, Leistung, Außen, Warmwasser) und sind oben ausgerichtet, sodass Beschriftung und Wert überall gleich hoch stehen. Die Warmwasser-Kachel zeigt das Programm nicht mehr, es steht schon oben.
- **Panel – Verlauf:** Leistung und PV werden als Treppe gezeichnet (der letzte Wert bleibt stehen, bis der nächste kommt), statt zwischen zwei Änderungen schräg zu verlaufen. Die 0‑Linie ist kräftiger und wird nicht mehr von der Kurve verdeckt.

**Korrigiert**
- Der Hinweis bei einem Sensorproblem sagte noch „Freigaben abgeschaltet“. Seit 2.4.1 regelt die Wärmepumpe dann selbst, der Text sagt das jetzt.

## 2.4.1 – 2026-11-18

**Geändert**
- **TWWP bei Sensorproblem:** Fällt ein Temperatursensor oder Sollwert aus, bleibt die normale Freigabe an und die PV-Freigabe geht aus. Die Wärmepumpe regelt dann selbst, statt dass das Warmwasser auskühlt. Gilt für die Integration und den Blueprint.

## 2.4.0 – 2026-11-18

**Neu**
- **Trinkwasser-Wärmepumpe (TWWP):** Neue Unterintegration, hinzufügen über „Trinkwasser-Wärmepumpe hinzufügen“ bei der Integration. Der Regler schaltet die Freigabe einer Trinkwasser-Wärmepumpe (kein Modbus-Gerät, du wählst die Schalter und Sensoren deiner Anlage) nach Wassertemperatur, PV-Überschuss und Tageszeit in den Programmen Normalbetrieb, PV-Betrieb, Minimumbetrieb und Nachtabschaltung. Er entscheidet jede Minute und startet im **Probelauf**: Er schaltet nichts und meldet, was er schalten würde. Mit dem Schalter „Regelung aktiv“ am Gerät übernimmt er die Steuerung; aktive Automationen, die dieselben Freigabe-Schalter nutzen, werden dabei gemeldet. Mindestlaufzeit und Mindestpause der Freigabe sind einstellbar (Standard 10 Minuten, 0 = aus).
- **TWWP-Entitäten:** Ein Wasserheizer mit dem Programm als Betriebsart; die Zahlen „Solltemperatur“, „Solltemperatur PV“ und „Mindesttemperatur“ (30–60 °C, ganze Grad, Standard 50, 60 und 40 °C); „Hysterese Einschalten“ (1–10 K, Standard 3 K) und „Hysterese Ausschalten“ (0–5 K, Standard 1 K); die Sensoren „Programm“, „PV-Status“, „Letzte Entscheidung“ und „Geplante Schaltungen“; die Binär-Sensoren „Heizt“ (aus der Leistung der Wärmepumpe, wenn eine gewählt ist, ab 20 W) und „Sensorproblem“.
- **Panel – Tab „Warmwasser“:** Zeigt je Wärmepumpe den Speicher mit Energiefluss und Status, eine Skala mit den Schaltschwellen, die Sollwerte als Schieberegler (die Hysterese ist eingeklappt) und einen Verlauf mit Programmen, Phasenbändern und Referenzlinien; die Ansicht „Alle“ ist voreingestellt. In der Übersicht gibt es bei den Kennzahlen eine Kachel „Warmwasser“ und Hinweise zur Regelung.
- **Blueprint „Trinkwasser-Wärmepumpe mit PV-Überschuss“:** Regelt die Freigabe einer Trinkwasser-Wärmepumpe (TWWP) über zwei Schalter nach Wassertemperatur, PV-Überschuss und Tageszeit (PV-Betrieb, Normalbetrieb, Minimumbetrieb, Nachtabschaltung). Fällt ein Sensor aus, werden die Freigaben abgeschaltet. Unabhängig von Modbus und der Integration nutzbar; Hysterese einstellbar (Eingaben „Hysterese Einschalten/Ausschalten“). Optional mit Mindestlaufzeit und Mindestpause des Freigabe-Schalters (Eingaben „Mindestlaufzeit“ und „Mindestpause“, Standard 10 Minuten, 0 = aus).
- **Raumtemperatur als Sensor:** Jeder Raum bekommt einen Sensor `sensor.<raum>_raumtemperatur` mit der Ist-Temperatur (Register 150+n, dieselbe wie am Thermostat), mit Langzeitstatistik. Auch Raum 1, der bisher keinen Temperatur-Sensor hatte.
- **Solltemperatur als Diagnose-Sensor:** Je Raum ein Sensor `sensor.<raum>_solltemperatur_bestatigt` mit dem vom Gerät bestätigten Sollwert (Register 180+n), mit Langzeitstatistik.
- **Schreibkontrolle:** Jeder geschriebene Wert (Solltemperatur, PTC-Freigabe, Kühlen, Lüfterstufe, Lüfterautomatik, Intensivlüftung, Betriebsart) wird gemerkt und mit dem Wert verglichen, den das Gerät zurückmeldet. Bestätigt es ihn nicht innerhalb von 30 Sekunden, steht eine Warnung im Log, und der Sensor „Letzter Schreibfehler“ zeigt dazu die Attribute `last_not_applied`, `last_not_applied_at` und `not_applied_count`. Der Solltemperatur-Sensor jedes Raums zeigt `last_sent`, `last_sent_at` und `write_status` (`pending`, `confirmed`, `not_applied`). Der neue Diagnose-Sensor `sensor.proxon_fwt_schreibstatus` zeigt „OK“, „Ausstehend“ oder „Nicht übernommen“. Das Gerät kann einen Wert auch bewusst abweichend setzen (zum Beispiel eine Lüfterstufe bei aktiver Automatik), dann erscheint ebenfalls die Warnung.

**Geändert**
- **Icon der PTC-Freigabe:** Der Schalter „PTC-Element freigegeben“ zeigt einen Schalter (`mdi:toggle-switch-variant`) statt des Heizkörpers, den der Sensor „PTC-Element aktiv“ schon nutzt. Ein in der Oberfläche gesetzter eigener Icon bleibt erhalten.
- **Panel – Verlauf:** Die Spuren haben je eine eigene Skala und teilen die Zeitachse. Die Zeitraumauswahl sitzt in der Kopfzeile der Verlaufskarte und lässt sich auch mobil bedienen.
- **Panel – Darstellung:** Die Chips in der Kopfzeile sind gleich hoch, kleine Schriften sind überall 1 px größer.
- **Optionen:** Der Energiezähler steht direkt unter dem Leistungssensor.

## 2.3.0 – 2026-11-17

**Geändert**
- **Raum-Thermostate (`climate`):** Die Betriebsart zeigt nur noch das PTC-Element des Raums: „Heizen“, solange es freigegeben ist, sonst „Aus“. Das Umschalten setzt die PTC-Freigabe des Raums (wie der Schalter). „Heizen/Kühlen“ entfällt. Die neue Aktion (`hvac_action`) zeigt „Heizt“, solange das PTC-Element läuft, sonst „Leerlauf“ bzw. „Aus“. **Automationen**, die auf den Zustand `heat_cool` oder auf einen festen Zustand `heat` prüfen, müssen angepasst werden.
- **Panel – Verlauf:** Ein gemeinsamer Zeitraum-Schalter gilt für Verlauf, Wärmepumpen-Laufzeit und Energie (Balken je Stunde, Tag oder Monat, der laufende Balken ist markiert, die Legende nennt den Stand der Daten). Die Karte „Jahresübersicht“ entfällt, sie geht im Zeitraum „1 Jahr“ auf.
- **Panel – Räume:** Der Ring im Raum lässt sich über den Punkt ziehen (auch per Pfeiltasten), umfasst den einstellbaren Bereich des Raums und hat keinen leeren Boden mehr. Das Raum-Popup ist neu gestaltet. Die Werte-Chips sind größer, die Betriebsart im Kopf ist ein Chip, die Kennzahlen zeigen immer vier Kacheln („–“ und der Grund „kein Wert“ oder „keine Quelle“ bei fehlendem Wert), und die PTC-Zeile in der Übersicht nennt auch die freigegebenen Räume.
- **Panel – Aktualisierung:** Neue Werte ändern nur noch die betroffenen Stellen, statt die ganze Oberfläche neu aufzubauen. Die Scroll-Position springt nicht mehr nach oben.

**Korrigiert**
- **Panel – Fokus:** Beim Wiederherstellen des Fokus nach einer Aktualisierung (zum Beispiel nach dem Schließen des Raum-Popups) trat ein JavaScript-Fehler auf (`CSS.escape`, der Name `CSS` war im Code der Stylesheet-Text). Das Panel hat dadurch die Aktualisierung abgebrochen. Gefunden vom neuen Browser-Test.
- **Rückmeldung nach dem Schreiben:** Ein zweiter Befehl kurz nach dem ersten (zum Beispiel PTC erst an, dann aus) wartete bis zu 10 Sekunden auf die Bestätigung des Geräts. Die Wartezeit zwischen zwei Rückmeldungen beträgt jetzt 1 Sekunde.

**Neu**
- **Energiezähler:** Neue optionale Einstellung `energy_entity` (Optionen der Integration und Dashboard-Editor). Mit einem Zähler zeigt die Energie-Karte den gemessenen Verbrauch je Stunde, Tag oder Monat aus der Langzeitstatistik (Wh, kWh und MWh) statt einer Schätzung aus der mittleren Leistung. Ohne Zähler bleibt es bei der Schätzung.
- **Wunschstufe einstellbar:** Neue Auswahl `select.…_preferred_fan_stage` (Stufe 1–4) und eine Stufenauswahl im Panel. Sie setzt die Lüfterstufe, die nach dem Wärmepumpenlauf wiederhergestellt wird.
- Neue Screenshots des Seitenpanels (hell und dunkel) in der README.
- `tests/browser/harness.html` und `tests/browser/smoke.py`: Testseite für das Panel mit Beispieldaten und ein Browser-Test, der auch in der CI läuft.

## 2.2.2 – 2026-11-13

**Korrigiert**
- **Stoßlüften:** Stufe 4 wird nicht mehr als „Wunschstufe“ gelernt. Vorher konnte die Lüfterstufe nach dem Stopp der Wärmepumpe dauerhaft auf 4 zurückspringen.
- **Boost-Ende:** Ist der Funktionsblock im Moment des Ablaufs nicht lesbar, wird das Ende im Minutentakt wiederholt, statt die Rückstellung zu überspringen. Nach einem HA-Neustart wartet der Timer auf die ersten Daten, statt mit einem Fehler abzubrechen.
- **Verbindungsverlust:** Antwortet die Anlage nur mit Modbus-Fehlern, erscheint jetzt auch bei 0 CO₂-/Feuchte-Sensoren der Verbindungsfehler und das Repair-Issue. Antworten mit zu wenigen Registern gelten als Lesefehler des Blocks.
- **PTC-Freigabe:** Konnte die Maske nicht gelesen werden, wird nicht mehr mit Maske 0 geschrieben (das hätte die Freigaben der anderen Räume gelöscht), sondern eine Meldung angezeigt.
- **Lüfterstufe wiederherstellen:** Der Schalter bleibt bei Verbindungsausfall verfügbar, die Einstellung geht beim HA-Neustart nicht mehr verloren.
- **Statistik:** Beim Herunterfahren stehen höchstens wenige Sekunden statt bis zu 5 Minuten Laufzeit, Starts und Filterstunden aus.
- **Blueprint CO₂-Intensivlüftung:** Die Rückstellung läuft nur, wenn die Intensivlüftung an ist, und die Szene gibt es pro Automation. Fehlt sie nach einem Neustart, wird nur die Intensivlüftung ausgeschaltet.
- **Panel:** Fokus-Selektoren sind maskiert, ein per Dienst verlängerter Boost zeigt die neue Endzeit, und bei mehreren Anlagen werden nicht mehr die Einstellungen der ersten verwendet.

**Geändert**
- **Räume und Bereiche:** Der in den Optionen gewählte Bereich wird nur noch gesetzt, wenn das Raumgerät noch keinen hat. Von Hand geänderte Bereiche bleiben erhalten.
- **Fehlermeldungen** sind übersetzt (de/en).
- **Verbindung:** Der Host in der Kennung einer TCP-Verbindung wird ohne Leerzeichen und klein geschrieben verwendet. Bestehende Einträge bleiben unverändert.
- Ungenutzter Code im Panel entfernt.

## 2.2.1 – 2026-11-09

**Geändert**
- **Verlauf:** Min, Max und Ø stehen als ausgerichtete Tabelle mit Kopfzeile unter dem Diagramm (Zahlen rechtsbündig, bei Leistung zusätzlich Σ in kWh). Die Legende zeigt die Kurven nicht mehr doppelt, sondern nur noch Wärmepumpe, Bypass und Vorzeitraum.
- **Operation-Karte:** Die „Wunschstufe“ steht eingerückt unter dem Schalter, Stoßlüften ist durch eine Trennlinie und eine betonte Überschrift abgesetzt.

**Korrigiert**
- **Anlagenschema:** Bei stehendem Kompressor erscheint kein Punkt mehr oben auf dem Ring, und die Beschriftung „Kompressor“ hat mehr Abstand zum Ring.

## 2.2.0 – 2026-11-08

**Geändert**
- **Seitenpanel, Kopf:** Links Logo und Titel, rechts zwei ruhige Chips: der Zustand der Wärmepumpe („Heizt“, „Kühlt“, „Bereit“, mit der Dauer daneben) und die Betriebsart. Bei Verbindungsverlust wird der Chip rot. Auf dem Handy stehen die Chips unter dem Titel.
- **Stoßlüften in der Karte „Betrieb“:** Die Karte „Schnellaktionen“ ist im Panel entfallen. Stoßlüften steht jetzt unter Betriebsart und Lüfterstufe: drei Dauer-Chips ohne Text (der Standard aus den Optionen ist umrandet), während des Boosts das Ende und ein Knopf „Beenden“. Der Karten-Abschnitt `quick` bleibt gültig und zeigt nur noch Stoßlüften.
- **„Alle Räume ±1 °C“ entfernt:** Die Aktion war kaum nötig und sah neben den Filtern aus wie ein Filter.
- **Räume als Dialog:** Die Details eines Raums klappen nicht mehr im Raster auf (alles verschob sich), sondern öffnen einen Dialog, auf dem Handy als Bottom-Sheet, mit Esc und Fokusführung.
- **Handy:** Hinweis-Knopf unter dem Text statt daneben, Raum-Kacheln ohne Icon (dafür mit Farbstreifen), Zeiträume im Verlauf als gleich breite Zeile, letzte Kennzahl-Kachel füllt die Zeile.
- **Hinweis-Abzeichen** sitzt auf dem Reiter „Diagnose“, wo die Hinweise stehen.
- **Auslieferung des Panels:** Die Dateien liegen als Module unter `/proxon_modbus/<Version>/`, dadurch lädt der Browser sie nach jedem Update neu. Der alte Pfad der Karte bleibt als Alias erhalten, manuell eingetragene Ressourcen funktionieren weiter.
- **Fähigkeits-Flags (Register 315)** werden beim Schreiben beachtet: Lüfterstufe, Betriebsart, Lüfter-Automatik und Intensivlüftung werden nicht geschrieben, wenn das Gerät sie eindeutig ablehnt. Es kommt eine verständliche Meldung.

**Korrigiert**
- **Panel:** Raumnamen und andere Texte werden maskiert; Schreibaktionen laufen nacheinander, sperren die Bedienung und melden Fehler als HA-Hinweis; schnelle Klicks am Soll-Stepper gehen nicht mehr verloren; der Verlaufscache ist an Gerät und Datenquelle gebunden (Fehler werden nach 15 s erneut versucht); Integrationsoptionen gelten ohne Neuladen; Leistung in kW/MW wird umgerechnet; der CO₂-Hinweis lässt sich ausblenden und kommt nicht bei kurzen Aussetzern zurück; die 7-Tage-Laufzeit hat einen Tooltip; die Raumreihenfolge folgt der Raumnummer; das Schreibfehler-Banner verschwindet nach einer Stunde.
- **Statistik:** Laufzeit, Starts und Filterstunden wurden im Betrieb praktisch nie gespeichert. Jetzt höchstens alle 5 Minuten und beim Entladen.
- **PTC-Freigabe:** Parallel geschaltete Räume überschrieben sich gegenseitig (gemeinsames Register). Die Schaltvorgänge sind jetzt serialisiert.
- **Stoßlüften:** kein Timer-Rest mehr bei fehlgeschlagenem Setup; ein Teilfehler beim Start lässt die Lüfter-Automatik nicht mehr aus; Start und Ende sind gegeneinander gesperrt; das Beenden wird höchstens fünfmal wiederholt; nach einem Moduswechsel wird nichts zurückgeschrieben; eine schon vorher laufende Intensivlüftung bleibt an. `start_boost` auf einem anderen Schalter meldet verständlich, dass es nur für Stoßlüften gilt.
- **„Filter getauscht“** geht beim Neustart nicht mehr verloren.
- **Verbindungsabbruch:** Ein Abfragezyklus bei toter Verbindung dauerte ein Vielfaches des Timeouts; er bricht jetzt nach zwei Verbindungsfehlern ab.
- **Aufräumen:** Nicht mehr bereitgestellte Entities (weniger CO₂-/Feuchtesensoren, Kühlen oder Umluftfilter abgeschaltet) werden aus der Registry entfernt, Storage-Dateien beim Entfernen der Integration gelöscht, das Panel wird bei Optionsänderungen nicht mehr neu registriert. Beim Neukonfigurieren wird der Titel übernommen.
- **Home Assistant 2027.8:** Die von HA 2026.10 gemeldeten Veraltungen sind behoben (Raumgeräte per `via_device_id`, Geräte-Lookup über `async_get_device_by_identifier`, `UnitOfRatio` für ppm).

**Intern**
- Das Frontend ist in ES-Module unter `www/lib/` aufgeteilt (kein Build-Schritt).
- Neue Tests: Coordinator mit schlanken Stubs, Render-Tests für alle Panel-Tabs, und 26 Integrationstests gegen ein echtes Test-Home-Assistant (Setup, Entities, ausgelieferte Dateien, Steuerung, Boost nach Neustart, Diagnose, Config-, Options- und Reconfigure-Flow). Die CI führt sie in drei Jobs aus.

## 2.1.0 – 2026-11-02

**Neu**
- **Hinweise im Panel ausblenden:** Warnungen und Infos lassen sich mit ✕ für 24 Stunden ausblenden (Fehler nicht), gespeichert im Home-Assistant-Benutzerprofil; die Zähler an den Reitern ignorieren ausgeblendete Hinweise. Die Kennzahlen stehen jetzt unter dem Anlagenschema.
- **Dashboard-Karte angeglichen:** Neuer Bereich `operation` (Betriebsart und Lüfterstufen in einer Karte, jetzt Standard; `mode` und `fan` bleiben einzeln möglich), neuer Bereich `quick` (Stoßlüften mit 15/30/60 Minuten), Räume zeigen „heizt“ nur bei aktivem PTC-Element, und „Status und Wartung“ zeigt das Filteralter, die Frist bis zur Zwangsabschaltung und den Knopf „Filter getauscht“.
- **Jahresübersicht im Verlauf-Tab:** Laufzeit, Energie und Starts der Wärmepumpe pro Monat über 12 Monate, mit mittlerer Außentemperatur und Markierung des letzten Filterwechsels. Die Werte stammen aus der Langzeitstatistik und füllen sich mit der Zeit; die Energie ist eine Näherung aus der mittleren Leistung.
- **Stoßlüften mit Timer:** Neuer Schalter „Stoßlüften" in der Integration. Er schaltet auf die höchste Stufe (Intensivlüftung bzw. Stufe 4) und stellt nach der gewählten Dauer (Standard 30 Minuten, im Panel 15/30/60 Minuten, per Dienst `proxon_modbus.start_boost` frei wählbar) automatisch den vorherigen Zustand wieder her, auch ohne offenes Panel und nach einem Neustart von Home Assistant. Das Panel nutzt ihn und zeigt die Endzeit an.
- **Dashboard-Karte `custom:proxon-fwt-card`:** Die Integration bringt eine eigene Karte mit (Betriebsart, Luftwege als Kreuzstrom-Wärmetauscher, Lüftung, Wärmepumpe, Kältekreis, Status, Räume). Sie wird automatisch geladen und findet die Entities selbst; Leistungsaufnahme und Außentemperatur sind optional und lassen sich durch eigene Entitäten ersetzen. Details in der README.
- **Seitenpanel „Proxon FWT“:** Eigener Eintrag in der Seitenleiste mit animiertem Anlagenschema (inkl. aller Temperaturmesspunkte), Kennzahlen mit berechneter Rückwärmzahl, Raum-Heatmap, Hinweis-Bannern und 24-Stunden-Verlauf. Die Karte `custom:proxon-fwt-card` hat dafür die optionalen Bereiche `schema`, `kpi`, `alerts` und `history` bekommen; Betriebsart-, Lüfter- und Raum-Bedienelemente haben Symbole und Farben.
- **Dashboard-Einstellungen in den Integrationsoptionen:** Außenseite des Wärmetauschers, eigener Leistungssensor und eigener Außentemperatursensor lassen sich zentral einstellen und gelten für Karte und Seitenpanel in jedem Browser (Abfrage über den neuen WebSocket-Befehl `proxon_modbus/settings`). Angaben in der Karte haben Vorrang.
- **Verlauf und Bypass:** Phasen mit offenem Sommerbypass sind im Verlauf (1 Tag, 1 Woche) als blaues Band markiert und fließen nicht in die Rückwärmzahl ein.
- **Verlauf mit Kennwerten:** unter dem Diagramm stehen Min, Max und Mittelwert je Kurve, bei der Leistung zusätzlich die Energie (kWh) im gewählten Zeitraum.
- **Vorzeitraum vergleichen:** Ein Schalter im Verlauf legt den vorherigen Zeitraum (gestern, letzte Woche, letzter Monat, Vorjahr) als gestrichelte Kurve darüber.
- **Neuer Sensor „Rückwärmzahl“:** die Rückwärmzahl wird jetzt in der Integration berechnet (bei offenem Bypass leer) und hat echte Langzeitstatistik. Karte und Panel nutzen ihn; Verlauf bei 1 Monat und 1 Jahr aus seiner Statistik, sobald vorhanden.
- **Kennzahlen mit Verlauf:** die Rückwärmzahl-Kachel zeigt eine 24-Stunden-Kurve; ein Klick auf eine Kennzahl (Zuluft, Rückwärmzahl, Leistung, Außen) öffnet im Panel den passenden Verlauf.
- **Diagnose neu gestaltet:** drei Status-Kacheln oben (Wärmepumpe, Gerätefilter, Systemfehler), darunter die Messwerte über die volle Breite und eine Karte „Laufzeit und Starts“ (heute / gesamt).
- **Eigene CO₂- und Feuchtesensoren pro Raum:** im Schritt „Namen und Bereiche“ lassen sich pro Raum, in einem aufklappbaren Bereich „eigene Sensoren“, vorhandene Sensoren anderer Geräte wählen. Sie ersetzen in Karte und Panel die Werte der externen Eingänge der Anlage.
- **Kühlbetrieb im Anlagenschema:** Bei Kühlbetrieb kehrt das Schema den Kältekreis um (Verdampfer und Kondensator tauschen die Seiten).
- **Lüfterstufe nach Wärmepumpenlauf wiederherstellen:** Die Anlage hebt die Lüfterstufe beim Anlaufen der Wärmepumpe an und nimmt sie danach nicht zurück. Der neue Schalter „Lüfterstufe nach Wärmepumpe wiederherstellen“ (standardmäßig aus) merkt sich die Stufe, die du bei stehender Wärmepumpe gewählt hast (nur Eco Sommer/Winter, Lüfter-Automatik aus), und setzt sie nach dem Lauf zurück. Die Wunschstufe zeigen Karte und Seitenpanel an.
- **Statistiken zur Wärmepumpe und zu den Filtern:** Neue Sensoren für Laufzeit und Starts der Wärmepumpe (heute und gesamt) sowie Betriebsstunden von Geräte- und Umluftfilter. Die Werte werden von der Integration selbst gezählt und überstehen Neustarts. Die Filterstunden beginnen von vorn, sobald die Anlage „Filter wechseln“ zurücknimmt. Sie zählen nur, solange die Anlage nicht aus ist.
- **Blueprint „Nachtabsenkung der Lüfterstufe“:** Nachts eine niedrigere Lüfterstufe, morgens wieder die normale (nur Eco Sommer/Winter, Lüfter-Automatik aus).
- **Diagnose-Download erweitert:** Enthält jetzt Abfrageintervall, letzten Schreibfehler, Stand der Lüfterstufen-Wiederherstellung und die Statistiken. Host und serielle Schnittstelle bleiben geschwärzt.
- **Reparatur-Meldungen:** Ist die Anlage länger als 10 Minuten nicht erreichbar oder schlagen drei Schreibbefehle hintereinander fehl, erscheint unter „Reparaturen“ eine Meldung mit Hinweisen. Sie verschwindet von selbst, sobald alles wieder funktioniert.
- **Karte und Panel auf dem Handy:** Bei schmalen Bildschirmen laufen Schema, Kacheln und Chips im Seitenpanel nicht mehr über den Rand. Die Karte erscheint in der Kartenauswahl mit Link zur Dokumentation.
- **Verlauf mit Wärmepumpen-Laufzeit:** Im 24-Stunden-Verlauf des Seitenpanels sind die Laufzeiten der Wärmepumpe grün hinterlegt. Eine neue Ansicht „7 Tage“ zeigt Laufzeit und Starts pro Tag (aus dem Recorder-Verlauf, es sind keine neuen Sensoren nötig).
- **Seitenpanel neu aufgebaut:** Vier Tabs (Übersicht, Räume, Verlauf, Diagnose; auf dem Handy als Leiste unten). Der Kopf zeigt nur noch Titel und eine Statuszeile („Wärmepumpe heizt · Eco Winter · seit 2 h 14 min“). Neu: Hinweise-Karte (Filter bald fällig, häufiges Takten, niedrige Rückwärmzahl, hohes CO₂), Schnellaktionen (Stoßlüften, alle Räume ±1 °C), Raumdetails im Seitenfenster, Farblegende mit Pfeilen in den Raumkacheln, Messwerte als Tabelle, Wartungsbalken für die Filter, anklickbarer Kompressor im Schema, Tooltips, Fokusrahmen und Ladeplatzhalter.
- **Räume-Seite neu:** Ringanzeige pro Raum (Ist-Temperatur, Soll-Marker), Soll direkt per − und + auf der Karte, Kennzahlen oben (Ø Temperatur, Heizende Räume, höchster CO₂-Wert, Ø Feuchte), Filter (Heizt, Abweichung, CO₂ hoch) und die Ansichten Karten, Vergleich und Liste. Details mit 24-Stunden-Verlauf klappen direkt in der Karte auf, die Seitenleiste entfällt.
- **Verlauf mit 30 Tagen:** Zeiträume 24 h / 7 Tage / 30 Tage (30 Tage aus den Langzeitstatistiken), Messgrößen wählbar (Temperaturen, Leistung, Kompressor, Rückwärmzahl, CO₂, Feuchte) mit Fadenkreuz und Tooltip, Laufzeit gegen Außentemperatur und Energie pro Tag (Näherung aus der mittleren Leistung). Die Karte hat dafür die optionalen Bereiche `runtime` und `energy`.
- **Gerätefilter in Tagen mit Zwangsabschaltungs-Warnung:** Der Wartungsbalken zeigt die Tage seit dem letzten Tausch (Standard 180, Option „Gerätefilter-Wechselintervall“). Sobald die Anlage „Filter tauschen“ meldet, läuft eine 21-Tage-Frist bis zur Zwangsabschaltung: neue Sensoren „Alter Gerätefilter“ und „Tage bis Zwangsabschaltung“, eine Reparaturmeldung (rot ab 7 Tagen) und ein Hinweis im Panel. Der Tausch wird erkannt, wenn die Anlage die Meldung zurücknimmt, oder per Knopf „Filter getauscht“. Der Umluftfilter ist optional (Option „Umluftfilter vorhanden“, Standard aus) und sonst ausgeblendet.
- **Panel:** Das Logo der Integration im Kopf, ausgewogenere Übersicht (Schema links, Kennzahlen, Lüftung und Schnellaktionen rechts), gleichmäßig verteilte Raumkarten, Diagnose in zwei Spalten. Die Rückwärmzahl nutzt jetzt die Zuluft nach dem Wärmetauscher und wird dadurch bei laufender Wärmepumpe nicht mehr verfälscht.
- **Namen und Bereiche schon beim Einrichten:** Nach „Räume und Sensoren“ folgt ein Schritt „Namen und Bereiche“ mit den bisherigen Raumnamen als Vorschlag, Zuordnung zu Home-Assistant-Bereichen (passende Bereiche werden nach dem Namen vorgeschlagen) und Sensor-Zuordnung. Die Felder in den Optionen haben jetzt lesbare Beschriftungen statt „room_1“.
- **Seite der Außenluft im Einrichtungsdialog:** Frischluft/Fortluft links oder rechts wird schon beim Einrichten gewählt (und weiter in den Optionen). Der Knopf „Außenseite rechts“ im Panel-Kopf ist entfallen, damit die Einstellung in jedem Browser gleich ist.
- **Grafischer Karten-Editor** für `custom:proxon-fwt-card`.
- **Blueprints:** „CO₂-gesteuerte Intensivlüftung“ und „Wartung und Störung melden“ unter `blueprints/automation/proxon_modbus`.
- **Raum → Home-Assistant-Bereich:** Im Namen-Schritt der Optionen lässt sich jedem Raum optional ein Bereich zuordnen. Das Raumgerät wird dann in diesen Bereich gelegt. Räume ohne Bereich bleiben unverändert (von Hand gesetzte Bereiche werden nie überschrieben).
- **Nicht verbaute Räume überspringen:** Ein leerer Raumname im Namen-Schritt der Optionen lässt diesen Raum aus — kein Gerät, keine Entities. So lassen sich Lücken in der Raumnummerierung abbilden (z. B. Raum 1–3 und 5, aber kein Raum 4); die Register werden weiter mitgelesen, weil die Reihenfolge die Registeradresse bestimmt.
- **Verwaiste Raumgeräte werden entfernt:** Wird die Raumanzahl in den Optionen verringert, verschwinden die Geräte der nicht mehr konfigurierten Räume beim Neuladen automatisch aus Home Assistant (nur Geräte dieser Integration).
- **Verbindung nachträglich ändern:** Neuer Reconfigure-Schritt (Einstellungen → Geräte & Dienste → Proxon FWT → ⋮ → **Neu konfigurieren**): Host, Port, serielle Parameter, Unit-ID und sogar der Wechsel zwischen TCP und RTU lassen sich ändern, ohne die Integration zu löschen. Das Formular ist mit den aktuellen Werten vorbelegt, die Verbindung wird vor dem Speichern getestet. Entities und Verlauf bleiben erhalten.
- **Diagnose-Download:** Unter Einstellungen → Geräte & Dienste → Proxon FWT → Diagnose herunterladen (Host/serielle Schnittstelle geschwärzt), inklusive der zuletzt fehlgeschlagenen Blöcke und der dekodierten Daten.
- **Neuer Diagnose-Sensor „Letzter Schreibfehler“:** Zeigt das zuletzt fehlgeschlagene Schreiben (Register, Wert, Grund). Attribute: Zeitpunkt und Anzahl der Fehler seit dem Start. So ist ein vom Gerät abgelehnter Befehl sichtbar, ohne ins Log zu schauen.

**Verbessert**
- **Ausfall pro Registerblock:** Schlägt das Lesen eines Registerblocks fehl (Gerät kurz beschäftigt, Block nicht vorhanden), werden nur die davon abhängigen Entities „nicht verfügbar“. Das gesamte Abfragen scheitert nur noch, wenn kein einziger Block antwortet (typisch: Verbindung weg). Bisher machte ein einzelner Lesefehler *alle* Entities nicht verfügbar.
- **Geräteseite besser gruppiert:** Die technischen Kältekreis-Werte (Temperatur vor Verdampfer, Verdampfer, nach Vorwärme, vor Kondensator, Kondensator, Kompressor, Drehzahl Kompressor) und die Wärmepumpen-Betriebszustände (Heiz-, Kühl-, Dauerbetrieb) stehen jetzt unter „Diagnose“. Die Entities bleiben aktiviert; Fehler-, Filter-Meldungen und die normalen Temperaturen bleiben unter „Sensoren“. Hinweis: Diagnose-Entities erscheinen nicht in automatisch erzeugten Dashboards und Bereichskarten.
- **Icons ergänzt:** PTC-Element aktiv (Heizkörper, durchgestrichen, wenn aus), Wärmepumpe Heizbetrieb (`mdi:heat-pump`), Kühlbetrieb (`mdi:snowflake`), Dauerbetrieb (`mdi:autorenew`), Betriebsart (vollständiger Zustand) und die Freischaltungs-Flags („… wählbar“) hatten bisher nur das Standard-Icon.
- **Schalter umbenannt:** „Lüfter-Automatik (Eco Sommer/Winter)“ heißt jetzt „Lüfter-Automatik“ (englisch „Fan auto mode“). Die Einschränkung auf Eco Sommer/Winter steht weiterhin in der README. Bestehende Entity-IDs bleiben unverändert; bei neuen Einrichtungen lautet sie `switch.<name>_lufter_automatik`.

**Korrigiert**
- **Thermostat-Betriebsart:** Die `climate`-Entity zeigte immer „Heizen/Kühlen“. Jetzt ist sie „Heizen“ und nur dann „Heizen/Kühlen“, wenn „Kühlen am Gerät verfügbar“ aktiv ist, das Gerät Kühlen freigeschaltet hat (Register 315, Bit 8) und die Kühlfreigabe (Register 306) an ist.
- **Einstellbarer Temperaturbereich:** Statt fest 18–24 °C gilt der Bereich laut Registerliste: Raum 1 (Wohnen) 18–30 °C direkt, alle anderen Räume ihre Mittentemperatur (Register 220+) ±3 °C in ganzen Grad, begrenzt auf 18–30 °C. Fehlt eine plausible Mittentemperatur, gilt 18–30 °C.
- **Mindestversion:** Home Assistant **2026.9.0** statt 2026.8.0 (ab dieser Version steht die `modbus`-Unit-API bereit). `modbus-connection[tmodbus]>=4.12.1` ist jetzt explizit in `manifest.json` unter `requirements` eingetragen.

## 2.0.0 – 2026-10-14

- **Umstellung auf das neue Modbus-Modell von Home Assistant:** Die Integration öffnet keine eigene pymodbus-Verbindung mehr, sondern fordert über `homeassistant.components.modbus.async_get_unit` eine Unit auf einer gemeinsam genutzten Verbindung an (Abhängigkeit `modbus`, Bibliothek `modbus-connection`). Anfragen werden zentral serialisiert, die Verbindung wird beim ersten Lesen geöffnet und nach Abbruch automatisch wieder aufgebaut, und sie schließt sich, wenn der letzte Nutzer entladen wird.
- Der Verbindungstest im Config-Flow nutzt `async_get_temporary_unit`.
- Konfiguration, Unique-IDs, Entities und Register bleiben unverändert — bestehende Einrichtungen funktionieren weiter.
- Die eigene Abhängigkeit `pymodbus` entfällt; die eigene Versionserkennung (`slave`/`device_id`) und Lock-Logik wurden entfernt.
- **Voraussetzung:** Eine Home-Assistant-Version, die die neue `modbus`-Unit-API enthält.

## 1.2.1 – 2026-09-05

- **Neue Option "Kühlen am Gerät verfügbar"** (Ersteinrichtung und Options-Flow, Standard: Ja) als Hauptschalter für alle Kühl-Entities:
  - **Ja (Standard):** `switch.cooling_enable` und `binary_sensor.heat_pump_cooling` werden wie gewohnt angelegt; ihre Verfügbarkeit richtet sich weiterhin live nach dem Kühlfähigkeits-Bit aus Register 315 (Bit 8) — unverändert zum bisherigen Verhalten.
  - **Nein:** `switch.cooling_enable`, `binary_sensor.heat_pump_cooling` und `binary_sensor.cooling_available` werden gar nicht erst angelegt, statt nur "nicht verfügbar" zu sein — für Anlagen, bei denen sich das Bit als unzuverlässig erwiesen hat.
- "Kompressor-Drehzahl" → "Drehzahl Kompressor" (passend zum Schema der Lüfterdrehzahlen); "Temperatur nach Vorwärmer" → "Temperatur nach Vorwärme"; "Wärmepumpe im Heiz-/Kühlbetrieb" → "Wärmepumpe Heiz-/Kühlbetrieb".
- CO₂-/Feuchte-Sensor-Standardnamen "CO2 1"/"Luftfeuchte 1" → "CO2-Sensor 1"/"Luftfeuchte-Sensor 1".
- Toten Übersetzungseintrag `cooling_enable_possible` entfernt (keine Entity nutzt ihn mehr seit `binary_sensor.cooling_available` eingeführt wurde).
- READMEs: vollständige Entity-Liste mit Friendly Name, Entity-ID und Beschreibung ergänzt, inklusive Erklärung, wie sich Entity-IDs aus Gerätename und Oberflächensprache ergeben.

## 1.2.0 – 2026-09-05

- **CO₂-/Feuchtesensoren können jetzt optional einem Raum zugeordnet werden.** In den Integrationsoptionen (Namen-Schritt) gibt es je Sensor ein Dropdown "Zentral (kein Raum)" oder einen der konfigurierten Räume — bei Zuordnung landet der Sensor auf dem Gerät dieses Raums statt auf dem zentralen Gerät. Ohne Zuordnung ändert sich nichts.
- Standard-Sensornamen "CO2 1" / "Luftfeuchte 1" heißen jetzt "CO2-Sensor 1" / "Luftfeuchte-Sensor 1".
- Temperatursensoren des zentralen Geräts einheitlich nach dem Schema "Temperatur *Ort*" benannt (z. B. "Temperatur Zuluft" statt "Zuluft-Temperatur").
- `binary_sensor`-Entities für Wärmepumpe im Heiz-/Kühl-/Dauerbetrieb zeigen jetzt "An"/"Aus" statt "In Betrieb"/"Außer Betrieb" (gleicher Grund wie der `ptc_active`-Fix in 1.1.1: die Geräteklasse `running` liest sich wie eine Verfügbarkeits- statt eine Ein/Aus-Aussage).
- Alle bisher standardmäßig deaktivierten Entities sind jetzt von Anfang an aktiviert (Kältemittelkreislauf-Temperaturen, Freischaltungs-Diagnose-Sensoren aus Register 315).

## 1.1.1 – 2026-09-05

- Bugfix: `binary_sensor.ptc_active` zeigte "Normal"/"Hot" statt "An"/"Aus", weil die Entity fälschlich die Home-Assistant-Geräteklasse `heat` nutzte (die für Temperatur-Warnschwellen gedacht ist, nicht für einen einfachen Ein/Aus-Zustand). Zeigt jetzt korrekt "An"/"Aus".

## 1.1.0 – 2026-09-05

- **Räume und Zentralfunktionen sind jetzt getrennte Geräte.** Es gibt weiterhin ein zentrales Gerät (Zu-/Ab-/Fortluft-Sensorik, Kühl-/Lüfter-Schalter, Lüfterstufe/Betriebsart), aber jeder Raum bekommt zusätzlich sein eigenes, mit dem zentralen Gerät verknüpftes Gerät (climate, PTC-Element-Zustand und -Freigabe, Mittentemperatur). Dadurch lassen sich die Entities eines Raums (z. B. der PTC-Zustand) viel leichter finden.
- **Neuer Sensor `binary_sensor.cooling_available`** (zentrales Gerät, standardmäßig aktiviert): zeigt direkt an, ob die Anlage laut Gerät (Register 315, Bit 8) überhaupt Kühlen unterstützt.
- Ist Kühlen laut diesem Bit nicht möglich, wird `switch.cooling_enable` **nicht verfügbar** (wie die bestehenden Lüfterstufen-/Automatik-Bedienelemente außerhalb ihrer Betriebsart), ebenso `binary_sensor.heat_pump_cooling`, da die Anlage diesen Zustand dann ohnehin nie melden kann.
- Terminologie: "Zusatzheizung" heißt jetzt durchgängig "PTC-Element".
- Interner Kommentar in `const.py`, der noch den Namen des Gateway-Herstellers zitierte, entfernt.

## 1.0.4 – 2026-09-05

- Terminologie korrigiert: "Proxon FWT" ist eine Frischluftwärmetechnik-
  Anlage (nicht "Wärmerückgewinnungs-/Wärmepumpen-Lüftungsanlage"), und das
  Gateway heißt "FWT Modbus-Gateway" (nicht "BusBridge Zimmermann"). Der
  Markenhinweis nennt jetzt nur noch "Proxon" als Marke.

## 1.0.3 – 2026-09-05

- Bugfix: Jeder Register-Zugriff (Verbindungstest im Config-Flow **und**
  normaler Betrieb) scheiterte mit `'float' object has no attribute
  'to_bytes'`. Ursache: Home Assistants `NumberSelector` liefert für die
  Felder "Port" und "Modbus-Teilnehmeradresse (Unit-ID)" einen `float`
  (z. B. `10.0`) statt eines `int`, und dieser Wert wurde nirgends
  explizit umgewandelt, bevor er bis zur PDU-Kodierung von pymodbus
  durchgereicht wurde. Jetzt werden Port und Unit-ID im Config-Flow und
  zusätzlich defensiv in `hub.py` (Port, Unit-ID, Baudrate, Datenbits,
  Stopbits) in `int` umgewandelt.

## 1.0.2 – 2026-09-05

- Der Config-Flow protokolliert jetzt den tatsächlichen Grund eines
  fehlgeschlagenen Verbindungstests (bisher nur bei wirklich unerwarteten
  Fehlern, nicht beim regulären "cannot_connect"-Fall) — sichtbar unter
  Einstellungen → System → Protokolle als "Proxon FWT connection test
  failed: ...".

## 1.0.1 – 2026-09-05

- Bugfix: Ein fehlgeschlagener Verbindungsaufbau zeigte im Config-Flow
  "Unerwarteter Fehler." statt einer verständlichen Meldung, weil `connect()`
  bei manchen pymodbus-/pyserial-Versionen eine Exception wirft statt sauber
  `False` zurückzugeben — das wurde nirgends abgefangen. Betraf auch einen
  Reconnect-Versuch mitten im laufenden Betrieb bei Lese-/Schreibzugriffen.

## 1.0.0 – 2026-09-05

Erstveröffentlichung.

- Config-Flow: Einrichtung per Modbus TCP oder Modbus RTU (USB-zu-Seriell),
  keine YAML-Konfiguration nötig.
- Options-Flow: Räume/externe Sensoren umbenennen, Raumanzahl (bis 16) und
  Abfrageintervall ändern, ohne die Integration neu einzurichten.
- `climate`-Entity pro Raum (Ist- und Solltemperatur).
- `sensor`-Entities für alle Messwerte auf Geräteebene (Luft-/
  Kältemittelkreislauf-Temperaturen, Kompressor-/Lüfterdrehzahlen,
  Leistungsaufnahme), Mittentemperatur je Raum, CO₂- und Feuchtesensoren,
  sowie ein diagnostischer Sensor für den vollständigen Betriebsart-Zustand.
- `binary_sensor`-Entities für Bypass-Zustand, Zusatzheizung (PTC) je Raum,
  System-/Filtermeldungen und Wärmepumpen-Betriebszustände.
- `switch`-Entities für globale Kühlfreigabe, Lüfter-Automatik,
  Intensivlüftung und Zusatzheizung (PTC) je Raum.
- `select`-Entities für Lüfterstufe und Betriebsart.
- Deutsche und englische Übersetzungen.
- Der Sollwert-Regler der Raum-`climate`-Entities ist auf 18–24 °C begrenzt.
- `select.fan_stage` und `switch.fan_auto` werden außerhalb von Eco
  Sommer/Winter nicht verfügbar, `switch.fan_intensive` außerhalb von
  Komfort — abgeglichen sowohl mit dem ursprünglichen Symcon-Dashboard als
  auch mit den bisherigen Home-Assistant-Automationen, die diese Integration
  ersetzt.
- Nach jedem Schreibvorgang wird jetzt `WRITE_SETTLE_DELAY` (2 s,
  `const.py`) gewartet, bevor die Bestätigung abgefragt wird — damit die
  Anlage einen Moment Zeit hat, den neuen Wert tatsächlich zu übernehmen,
  statt den Zustand von vor dem Schreiben zurückzulesen.
- Eigenständig gestaltetes Integrations-Icon (`brands/`), einreichungsfertig
  für das `home-assistant/brands`-Repository, damit es in der
  Home-Assistant-Oberfläche erscheint.
- README auf Deutsch (Standard, `README.md`) und Englisch (`README.en.md`)
  verfügbar, inklusive Haftungsausschluss und Copyright-/Lizenzhinweis.
- Der Config-Flow testet die Verbindung jetzt wirklich (verbinden und ein
  bekanntes Register lesen), bevor der Eintrag angelegt wird, statt erst
  danach stillschweigend zu scheitern; dabei auch einen Bug behoben, durch
  den Baudrate/Datenbits/Stopbits bei der RTU-Einrichtung als Text statt als
  Zahl gespeichert wurden.
- Schlägt der Verbindungsaufbau beim Start von Home Assistant fehl (Gerät
  gerade nicht erreichbar), löst die Integration jetzt `ConfigEntryNotReady`
  aus, damit Home Assistant automatisch mit Backoff erneut versucht, statt
  den Eintrag dauerhaft als fehlgeschlagen zu markieren.

[← README](../../README.md) · [English](../en/entities.md)

# Entities

Es werden zwei Arten von Geräten angelegt: ein **zentrales Gerät** (standardmäßig "Proxon FWT") für die Funktionen der Gesamtanlage, und **ein eigenes Gerät je konfiguriertem Raum** (benannt nach dem jeweiligen Raumnamen), das mit dem zentralen Gerät verknüpft ist.

**Zentrales Gerät (Zentralfunktionen):**

- **`sensor.*`** — Zu-/Ab-/Fort-/Frischlufttemperaturen, Kältemittelkreislauf-Temperaturen, Außentemperatur, Drehzahl Kompressor, Leistungsaufnahme, Rückwärmzahl, Lüfterdrehzahlen, dazu ein diagnostischer "Betriebsart (vollständiger Zustand)"-Sensor sowie alle konfigurierten CO₂-/Feuchtesensoren (sofern nicht einem Raum zugeordnet, siehe unten).
- **`binary_sensor.*`** — Bypass-Zustand, Abtauung und Vorwärmung (abgeleitet), **Kühlen verfügbar** (siehe unten), System-/Filtermeldungen, Wärmepumpe Heiz-/Kühl-/Dauerbetrieb, sowie (Diagnose) die übrigen "ist X gerade wählbar"-Freischaltungs-Flags aus Register 315.
- **`switch.*`** — globale Kühlfreigabe, Lüfter-Automatik, Intensivlüftung, **Stoßlüften** (mit Timer) und die optionale Lüfterstufen-Wiederherstellung.
- **`select.*`** — Lüfterstufe (Aus/1–4), Betriebsart (Aus/Eco Sommer/Eco Winter/Komfort/Ofenbetrieb) und **Wunschstufe** (1–4, die Stufe, die nach dem Wärmepumpenlauf wiederhergestellt wird; reine Software-Einstellung).
- **`button.*`** — **Filter getauscht**: setzt Alter und Frist des Gerätefilters zurück (siehe [Filter und Wartung](betrieb.md#filter-und-wartung)).

**Je Raum:**

- **`climate.<raum>`** — aktuelle Temperatur (Register `150+n`), Solltemperatur (gelesen von `180+n`, geschrieben auf das separate, nur schreibbare Register `200+n`). Der einstellbare Bereich folgt dem Gerät: Raum 1 (Wohnen) direkt 18–30 °C, alle anderen Räume ihre Mittentemperatur ±3 °C (ganze Grad, innerhalb 18–30 °C; fehlt die Mittentemperatur, gilt 18–30 °C). Die Betriebsart zeigt nur das PTC-Element des Raums: „Heizen“, solange es freigegeben ist (Register 302), sonst „Aus“; das Umschalten setzt die PTC-Freigabe (Register 301). Die Aktion zeigt „Heizt“, solange das PTC-Element läuft (Register 300), sonst „Leerlauf“ bzw. „Aus“.
- **`binary_sensor.*`** — PTC-Element aktiv (aktueller **Zustand**, Register 300).
- **`switch.*`** — PTC-Element freigegeben (**Freigabe**, Register 301/302).
- **`sensor.*`** — Raumtemperatur (Ist-Temperatur, wie `current_temperature` des Thermostats, aber als Sensor mit Langzeitstatistik) Solltemperatur (bestätigt, Diagnose; mit den Attributen `last_sent`, `last_sent_at` und `write_status` = `pending`/`confirmed`/`not_applied`) und Mittentemperatur (Raum 2–N, Rückmeldung vom Bedienteil).
- Optional auch ein oder mehrere **CO₂-/Feuchtesensoren**, wenn ihnen im Options-Flow (Namen-Schritt) dieser Raum zugewiesen wurde.

Eine vollständige Liste aller Entities mit Beschreibung steht weiter unten unter [Alle Entities im Detail](#alle-entities-im-detail).

## Kühlen verfügbar — manuelle Einstellung als Hauptschalter

Register 315 Bit 8 soll laut Dokumentation melden, ob die Anlage Kühlen überhaupt unterstützt — in der Praxis hat sich dieses Bit aber bei manchen Anlagen als nicht zuverlässig erwiesen. Deshalb gibt es dafür zusätzlich eine **manuelle Einstellung** ("Kühlen am Gerät verfügbar", Ersteinrichtung und Options-Flow, Standard: Ja), die als grober Hauptschalter wirkt:

- **Ja (Standard):** Kühl-Entities werden ganz normal angelegt, und ihre Verfügbarkeit richtet sich weiterhin **live nach dem Bit** — genau wie bei jedem anderen betriebsartabhängigen Bedienelement. Meldet die Anlage über das Bit gerade "kein Kühlen möglich", werden `switch.proxon_fwt_kuhlung_freigegeben` und `binary_sensor.proxon_fwt_warmepumpe_kuhlbetrieb` entsprechend nicht verfügbar — auch wenn die Einstellung selbst auf Ja steht.
- **Nein:** Du hast damit unabhängig vom Bit festgelegt, dass diese Anlage grundsätzlich kein Kühlen unterstützt. In diesem Fall werden `switch.proxon_fwt_kuhlung_freigegeben`, `binary_sensor.proxon_fwt_warmepumpe_kuhlbetrieb` **und** `binary_sensor.proxon_fwt_kuhlen_verfugbar` gar nicht erst angelegt (nicht nur "nicht verfügbar" — sie existieren dann nicht).

`binary_sensor.proxon_fwt_kuhlen_verfugbar` zeigt (sofern angelegt) den **rohen Bit-Wert** aus Register 315 — praktisch, um zu beobachten, wie zuverlässig das Bit bei deiner Anlage tatsächlich ist.

Drei weitere Bedienelemente ergeben nur in bestimmten Betriebsarten Sinn und werden außerhalb davon ebenfalls **nicht verfügbar**:

| Entity (Standardname "Proxon FWT") | Nur verfügbar bei |
|---|---|
| `select.proxon_fwt_lufterstufe` | Eco Sommer / Eco Winter |
| `switch.proxon_fwt_lufter_automatik` | Eco Sommer / Eco Winter |
| `switch.proxon_fwt_intensivluftung` | Komfort |

Eine "nicht verfügbare" Entity existiert weiterhin (damit Automationen, die darauf verweisen, beim Moduswechsel nicht kaputtgehen), nimmt aber keine Befehle an und wird im Dashboard üblicherweise ausgegraut dargestellt.

## Alle Entities im Detail

Die Entity-ID entsteht aus Gerätename + Entity-Name (Home Assistants Standard-Schema bei `has_entity_name`). Home Assistant vergibt sie **einmalig bei der Ersteinrichtung** des jeweiligen Geräts (zentral oder je Raum) und behält sie danach bei — auch wenn du den Anzeigenamen später änderst oder die Oberflächensprache umstellst.

Die Namen (und damit auch die Entity-IDs) richten sich außerdem nach der **zum Einrichtungszeitpunkt aktiven Sprache deiner Home-Assistant-Oberfläche**: Läuft HA auf Deutsch, entstehen deutsche Entity-IDs wie unten gezeigt (z. B. `sensor.proxon_fwt_temperatur_zuluft`); läuft HA auf Englisch oder einer anderen Sprache ohne eigene Übersetzung (Fallback), entstehen stattdessen englische wie in der [englischen README](../en/entities.md#all-entities-in-detail) (z. B. `sensor.proxon_fwt_supply_air_temperature`). Innerhalb einer Installation ist das immer einheitlich, nie gemischt.

Die Tabellen unten gehen vom Standard-Gerätenamen **"Proxon FWT"** (→ `proxon_fwt`) und einem Beispielraum **"Wohnen"** aus. Hast du bei der Einrichtung einen anderen Namen vergeben, sehen deine tatsächlichen Entity-IDs entsprechend anders aus — nachträgliches Umbenennen in Home Assistant ändert dagegen nur den Anzeigenamen, nicht mehr die bereits vergebene Entity-ID.

**Zentrales Gerät — `sensor`**

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Temperatur Zuluft | `sensor.proxon_fwt_temperatur_zuluft` | Zuluft-Temperatur (Register 100) |
| Temperatur Abluft | `sensor.proxon_fwt_temperatur_abluft` | Abluft-Temperatur (Register 101) |
| Temperatur Fortluft | `sensor.proxon_fwt_temperatur_fortluft` | Fortluft-Temperatur (Register 102) |
| Temperatur Frischluft | `sensor.proxon_fwt_temperatur_frischluft` | Frischluft-Temperatur (Register 103) |
| Temperatur vor Verdampfer | `sensor.proxon_fwt_temperatur_vor_verdampfer` | Kältemittel-Temperatur vor dem Verdampfer (Register 104) |
| Temperatur Verdampfer | `sensor.proxon_fwt_temperatur_verdampfer` | Kältemittel-Temperatur am Verdampfer (Register 105) |
| Temperatur nach Vorwärme | `sensor.proxon_fwt_temperatur_nach_vorwarme` | Temperatur nach der Vorerwärmung (Register 106) |
| Temperatur vor Kondensator | `sensor.proxon_fwt_temperatur_vor_kondensator` | Kältemittel-Temperatur vor dem Kondensator (Register 107) |
| Temperatur Kondensator | `sensor.proxon_fwt_temperatur_kondensator` | Kältemittel-Temperatur am Kondensator (Register 108) |
| Temperatur Kompressor | `sensor.proxon_fwt_temperatur_kompressor` | Kompressor-Temperatur (Register 109) |
| Temperatur Außen | `sensor.proxon_fwt_temperatur_aussen` | Außentemperatur (Register 110) |
| Drehzahl Kompressor | `sensor.proxon_fwt_drehzahl_kompressor` | Kompressor-Drehzahl in U/min (Register 111) |
| Rückwärmzahl | `sensor.proxon_fwt_ruckwarmzahl` | Wirkungsgrad des Wärmetauschers in % ((Abluft − vor Verdampfer) / (Abluft − Eintritt)), bei aktiver Vorwärmung mit korrigiertem Eintritt; bei offenem Sommerbypass oder zu kleinem Temperaturunterschied leer; mit Langzeitstatistik |
| Leistungsaufnahme | `sensor.proxon_fwt_leistungsaufnahme` | Aktuelle Leistungsaufnahme der Anlage in Watt (Register 113) |
| Drehzahl Zuluftventilator | `sensor.proxon_fwt_drehzahl_zuluftventilator` | Drehzahl des Zuluftventilators in U/min (Register 114) |
| Drehzahl Abluftventilator | `sensor.proxon_fwt_drehzahl_abluftventilator` | Drehzahl des Abluftventilators in U/min (Register 115) |
| Betriebsart (vollständiger Zustand) | `sensor.proxon_fwt_betriebsart_vollstandiger_zustand` | Diagnostischer Enum-Sensor mit allen möglichen Zuständen von Register 314, inklusive der drei, die nicht direkt anwählbar sind (Notbetrieb, Einfrierschutz, Einregulierung) |
| Alter Gerätefilter | `sensor.proxon_fwt_alter_geratefilter` | Tage seit dem letzten Filterwechsel (von der Integration gezählt, neustartfest). Attribute: Zeitpunkt des Wechsels und der Filtermeldung |
| Tage bis Zwangsabschaltung | `sensor.proxon_fwt_tage_bis_zwangsabschaltung` | Verbleibende Tage, nachdem die Anlage den Filterwechsel gemeldet hat (21 Tage Frist); sonst „unbekannt“ |
| Betriebsstunden Gerätefilter | `sensor.proxon_fwt_betriebsstunden_geratefilter` | Betriebsstunden seit dem letzten Wechsel |
| Betriebsstunden Umluftfilter | `sensor.proxon_fwt_betriebsstunden_umluftfilter` | Nur vorhanden, wenn in den Optionen ein Umluftfilter angegeben ist |
| Wärmepumpe Laufzeit heute / gesamt | `sensor.proxon_fwt_warmepumpe_laufzeit_heute`, `…_gesamt` | Laufzeit der Wärmepumpe in Stunden, von der Integration gezählt (Gesamtwert mit Langzeitstatistik) |
| Wärmepumpe Starts heute / gesamt | `sensor.proxon_fwt_warmepumpe_starts_heute`, `…_gesamt` | Anzahl der Verdichterstarts |
| Schreibstatus | `sensor.proxon_fwt_schreibstatus` | Diagnose: „OK“, „Ausstehend“ (ein geschriebener Wert wartet auf die Bestätigung des Geräts) oder „Nicht übernommen“ (bis ein späterer Schreibvorgang bestätigt wird). Das Attribut `writes` listet den letzten Schreibvorgang je Register |
| Letzter Schreibfehler | `sensor.proxon_fwt_letzter_schreibfehler` | Diagnose: zuletzt fehlgeschlagener Schreibbefehl (Register, Wert, Grund). Attribute `last_not_applied`, `last_not_applied_at`, `not_applied_count`: Schreibvorgänge, die das Gerät angenommen, aber nicht innerhalb von 30 s bestätigt hat |
| *(benutzerdefinierter Name)* | `sensor.proxon_fwt_<name>` | CO₂-Sensor(en) in ppm, sofern konfiguriert und keinem Raum zugeordnet (Register 350+n) |
| *(benutzerdefinierter Name)* | `sensor.proxon_fwt_<name>` | Feuchtesensor(en) in % rel. Feuchte, sofern konfiguriert und keinem Raum zugeordnet (Register 360+n) |

**Zentrales Gerät — `binary_sensor`**

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Bypass aktiv | `binary_sensor.proxon_fwt_bypass_aktiv` | Ob die Bypass-Klappe aktuell geöffnet ist (Register 112) |
| Abtauung | `binary_sensor.proxon_fwt_abtauung` | Abgeleitet, da nicht auslesbar: Bypass offen, Kompressor läuft, Frischluft unter 10 °C, kein Kühlbetrieb |
| Vorwärmung aktiv | `binary_sensor.proxon_fwt_vorwarmung_aktiv` | Abgeleitet: Zuluftventilator läuft und die Luft nach der Vorwärmung ist mindestens 5 K wärmer als die Frischluft |
| Kühlen verfügbar | `binary_sensor.proxon_fwt_kuhlen_verfugbar` | Rohes Diagnose-Bit aus Register 315 (Bit 8) — siehe [Kühlen verfügbar](#kühlen-verfügbar--manuelle-einstellung-als-hauptschalter) oben; nur vorhanden, wenn "Kühlen am Gerät verfügbar" = Ja |
| Systemfehler | `binary_sensor.proxon_fwt_systemfehler` | Sammelfehler-Meldung (Register 380, Bit 0) |
| Gerätefilter | `binary_sensor.proxon_fwt_geratefilter` | Filterwechsel am Gerät fällig (Register 380, Bit 2) |
| Umluftfilter | `binary_sensor.proxon_fwt_umluftfilter` | Filterwechsel Umluft fällig (Register 380, Bit 3) |
| Wärmepumpe Heizbetrieb | `binary_sensor.proxon_fwt_warmepumpe_heizbetrieb` | Wärmepumpe arbeitet aktuell im Heizbetrieb (Register 380, Bit 4) |
| Wärmepumpe Kühlbetrieb | `binary_sensor.proxon_fwt_warmepumpe_kuhlbetrieb` | Wärmepumpe arbeitet aktuell im Kühlbetrieb (Register 380, Bit 5); nur vorhanden, wenn "Kühlen am Gerät verfügbar" = Ja, und auch dann nicht verfügbar, solange das Gerät selbst (Register 315, Bit 8) gerade kein Kühlen meldet |
| Wärmepumpe Dauerbetrieb | `binary_sensor.proxon_fwt_warmepumpe_dauerbetrieb` | Wärmepumpe läuft im Dauerbetrieb (Register 380, Bit 6) |
| Betriebsartwechsel möglich | `binary_sensor.proxon_fwt_betriebsartwechsel_moglich` | Diagnostisches "ist X gerade wählbar"-Flag, live aus Register 315, Bit 0 |
| Lüfterstufe Aus wählbar | `binary_sensor.proxon_fwt_lufterstufe_aus_wahlbar` | Register 315, Bit 1 |
| Lüfterstufe 1 wählbar | `binary_sensor.proxon_fwt_lufterstufe_1_wahlbar` | Register 315, Bit 2 |
| Lüfterstufe 2 wählbar | `binary_sensor.proxon_fwt_lufterstufe_2_wahlbar` | Register 315, Bit 3 |
| Lüfterstufe 3 wählbar | `binary_sensor.proxon_fwt_lufterstufe_3_wahlbar` | Register 315, Bit 4 |
| Lüfterstufe 4 wählbar | `binary_sensor.proxon_fwt_lufterstufe_4_wahlbar` | Register 315, Bit 5 |
| Lüfterstufe Automatik wählbar | `binary_sensor.proxon_fwt_lufterstufe_automatik_wahlbar` | Register 315, Bit 6 |
| Intensivlüftung wählbar | `binary_sensor.proxon_fwt_intensivluftung_wahlbar` | Register 315, Bit 7 |

**Zentrales Gerät — `switch`**

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Kühlung freigegeben | `switch.proxon_fwt_kuhlung_freigegeben` | Schaltet die globale Kühlfreigabe (Register 305 schreiben / 306 lesen); nur vorhanden, wenn "Kühlen am Gerät verfügbar" = Ja, und auch dann nicht verfügbar, solange das Gerät selbst (Register 315, Bit 8) gerade kein Kühlen meldet |
| Lüfter-Automatik | `switch.proxon_fwt_lufter_automatik` | Schaltet die automatische Lüfterstufenregelung (Register 309/310); nur verfügbar in Eco Sommer/Winter |
| Intensivlüftung | `switch.proxon_fwt_intensivluftung` | Schaltet die Intensivlüftung (Register 311/312); nur verfügbar im Komfort-Modus |
| Stoßlüften | `switch.proxon_fwt_stossluften` | Höchste Lüfterstufe für die in den Optionen eingestellte Dauer, danach stellt die Integration den vorherigen Zustand selbst wieder her (siehe [Stoßlüften](betrieb.md#stoßlüften)) |
| Lüfterstufe nach Wärmepumpe wiederherstellen | `switch.proxon_fwt_lufterstufe_nach_warmepumpe_wiederherstellen` | Rein softwareseitig, standardmäßig aus: merkt die bei stehender Wärmepumpe gewählte Stufe und setzt sie nach jedem Lauf zurück |

**Zentrales Gerät — `select`**

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Lüfterstufe | `select.proxon_fwt_lufterstufe` | Wählt die Lüfterstufe Aus/1–4 (Register 307 schreiben / 308 lesen); nur verfügbar in Eco Sommer/Winter |
| Betriebsart | `select.proxon_fwt_betriebsart` | Wählt die Betriebsart Aus/Eco Sommer/Eco Winter/Komfort/Ofenbetrieb (Register 313 schreiben / 314 lesen) |
| Wunschstufe | `select.proxon_fwt_wunschstufe` | Die Lüfterstufe 1–4, die nach dem Wärmepumpenlauf wiederhergestellt wird (nur Software, schreibt nichts ans Gerät); wird außerdem gelernt, sobald sich die Lüfterstufe bei stehender Wärmepumpe ändert |

**Zentrales Gerät — `button`**

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Filter getauscht | `button.proxon_fwt_filter_getauscht` | Meldet der Integration den Filterwechsel: Alter und Frist beginnen neu |

**Je Raum-Gerät** (Beispiel Raum "Wohnen")

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Wohnen (Raumname, `climate`) | `climate.wohnen` | Ist-Temperatur (Register 150+n) und Solltemperatur (gelesen von 180+n, geschrieben auf 200+n), Regler 18–30 °C (Raum 1) bzw. Mittentemperatur ±3 °C. Betriebsart „Heizen“/„Aus“ = PTC freigegeben oder nicht (umschaltbar), Aktion „Heizt“ solange das PTC-Element läuft |
| PTC-Element aktiv | `binary_sensor.wohnen_ptc_element_aktiv` | Aktueller **Zustand** der elektrischen Zusatzheizung dieses Raums (Register 300, Bit n) |
| PTC-Element freigegeben | `switch.wohnen_ptc_element_freigegeben` | **Freigabe** der elektrischen Zusatzheizung dieses Raums (Register 301 schreiben / 302 lesen, Bit n) |
| Raumtemperatur | `sensor.wohnen_raumtemperatur` | Ist-Temperatur des Raums (Register 150+n), dieselbe wie am Thermostat |
| Solltemperatur (bestätigt) | `sensor.wohnen_solltemperatur_bestatigt` | Diagnose: vom Gerät bestätigter Sollwert (Register 180+n), derselbe wie am Thermostat |
| Mittentemperatur | `sensor.wohnen_mittentemperatur` | Rückmeldung vom Bedienteil des Raums (Register 220+n, nur Raum 2–N) |
| *(benutzerdefinierter Name)* | `sensor.wohnen_<name>` | CO₂- bzw. Feuchtesensor, wenn diesem Raum im Options-Flow zugewiesen |

**Trinkwasser-Wärmepumpe: Legionellenschutz** (Beispiel Name "Warmwasser"; siehe [Betrieb](betrieb.md#legionellenschutz-trinkwasser-wärmepumpe))

| Friendly Name | Entity-ID | Beschreibung |
|---|---|---|
| Legionellenschutz | `switch.warmwasser_legionellenschutz` | Schaltet die Funktion ein oder aus (standardmäßig aus) |
| Legionellenschutz Abstand | `number.warmwasser_legionellenschutz_abstand` | 7–90 Tage, Standard 30 |
| Legionellenschutz Temperatur | `number.warmwasser_legionellenschutz_temperatur` | 55–65 °C, Standard 60 |
| Legionellenschutz Haltezeit | `number.warmwasser_legionellenschutz_haltezeit` | 10–180 min, Standard 60 |
| Legionellenschutz starten | `button.warmwasser_legionellenschutz_starten` | Startet jetzt einen Lauf; nur bei eingeschalteter Funktion und aktiver Regelung, nicht unter der Frostgrenze |
| Legionellenschutz abbrechen | `button.warmwasser_legionellenschutz_abbrechen` | Beendet den laufenden Lauf |
| Legionellenschutz Status | `sensor.warmwasser_legionellenschutz_status` | Aus, Bereit, Fällig, Zu kalt, Heizt auf, Hält die Temperatur oder Nicht erreicht |
| Legionellenschutz zuletzt erreicht | `sensor.warmwasser_legionellenschutz_zuletzt_erreicht` | Wann die Temperatur zuletzt lange genug gehalten wurde, egal in welchem Programm; auch bei ausgeschalteter Funktion |

Sobald ein Lauf heizt, zeigen auch der Wasserheizer und das Programm der Wärmepumpe „Legionellenschutz“, noch nicht beim Warten auf die Mindestpause.

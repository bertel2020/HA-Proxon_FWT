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

## Blueprints

Vier Automatisierungs-Vorlagen liegen unter [`blueprints/automation/proxon_modbus`](../../blueprints/automation/proxon_modbus):

| Blueprint | Import | Zweck |
|---|---|---|
| CO₂-gesteuerte Intensivlüftung | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/co2_intensive_ventilation.yaml) | Bei hohem CO₂-Wert in den Komfort-Modus wechseln und die Intensivlüftung einschalten; danach Intensivlüftung aus und vorherige Betriebsart wiederherstellen. Die Intensivlüftung gibt es am Gerät nur im Komfort-Modus. |
| Wartung und Störung melden | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/maintenance_alert.yaml) | Benachrichtigung (frei wählbar) bei Filterwechsel oder Systemfehler. |
| Nachtabsenkung der Lüfterstufe | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/night_setback.yaml) | Nachts eine niedrigere Lüfterstufe, morgens wieder die normale (nur Eco Sommer/Winter, Lüfter-Automatik aus). |
| Trinkwasser-Wärmepumpe mit PV-Überschuss | [![Blueprint importieren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/bertel2020/HA-Proxon_FWT/blob/main/blueprints/automation/proxon_modbus/twwp_pv.yaml) | Regelt die Freigabe einer Trinkwasser-Wärmepumpe (TWWP) nach Wassertemperatur, PV-Überschuss und Tageszeit (PV-Betrieb, Normalbetrieb, Minimumbetrieb, Nachtabschaltung); schaltet bei ausgefallenem Sensor ab. Unabhängig von Modbus: Die TWWP wird nur über zwei Freigabe-Schalter gesteuert. Hysterese einstellbar. Dieselbe Regelung steckt als Unterintegration in der Integration, nicht beide für dieselben Schalter verwenden. |

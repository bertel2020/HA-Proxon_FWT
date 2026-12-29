[← README](../../README.md) · [English](../en/card.md)

# Dashboard-Karte

Die Integration bringt eine eigene Dashboard-Karte mit: **`custom:proxon-fwt-card`**. Sie wird beim Start von Home Assistant automatisch geladen, es ist keine Lovelace-Ressource nötig. Nach einem Update einmal den Browser-Cache leeren bzw. die Seite hart neu laden.

```yaml
type: custom:proxon-fwt-card
```

<table>
  <tr>
    <td width="33%" valign="top"><img src="../images/card-compact.png" alt="Karte, Voreinstellung compact"></td>
    <td width="33%" valign="top"><img src="../images/card-tabs.png" alt="Karte, Layout tabs"></td>
    <td width="33%" valign="top"><img src="../images/card-standard.png" alt="Karte, Voreinstellung standard"></td>
  </tr>
</table>

Von links: `preset: compact`, `layout: tabs`, `preset: standard` (mit Beispieldaten).

Die Karte findet alle Entities der Integration selbst (über Plattform und Entity-Schlüssel, nicht über feste Entity-IDs) und zeigt:

- **Überblick** (`overview`): Zustand der Anlage (heizt, kühlt, Leerlauf, Aus oder gesperrt), Betriebsart und Lüfterstufe sowie die Werte, auf die es ankommt: Zuluft, Abluft, Frischluft, Leistung und (mit PTC-Sensor) PTC-Leistung. Jeder Wert öffnet den Dialog seiner Entität
- **Bedienung** (`operation`): Betriebsart (Aus, Eco Sommer, Eco Winter, Komfort, Ofenbetrieb), Lüfterstufe (0–4, Auto), Intensivlüftung, Stoßlüften und die Kühlungsfreigabe. Nicht wählbare Stufen sind ausgegraut; Notbetrieb, Einfrierschutz und Einregulierung werden als gesperrter Zustand angezeigt. Mit dem Überblick teilt sich die Bedienung eine Karte
- **Anlagenschema** (`schema`): Wärmetauscher, Lüfter und Kältekreis mit allen Fühlern; in schmalen Karten (unter 620 px) die einfache Ansicht: beide Luftwege mit Wärmerückgewinnung und Bypass, darunter Wärmepumpe, Kompressor, Ventilatoren, Vorwärme, Verdampfer, Kondensator und Gerätefilter
- **Räume** (`rooms`) als Kacheln oder Liste mit Detailansicht: Soll/Ist, CO₂, Feuchte, PTC-Zustand und -Freigabe je Raum, dazu eine PTC-Zeile (aktiv, freigegeben, Leistung). Ein Raum zeigt „PTC heizt“ nur bei aktivem PTC-Element, sonst „im/unter/über Soll“, ohne Messwert „Keine Daten“
- **Warmwasser** (`hotwater`): nur mit angelegter Trinkwasser-Wärmepumpe. Wassertemperatur mit Zustand und Programm, Skala mit den drei Sollwerten, Soll-Stepper für Minimum, Normal und PV, die Programme der letzten 24 Stunden und der Schalter der Regelung (Automatik oder Probelauf). Im Layout `tabs` ein eigener Tab
- **Wartung** (`status`): Fehler, Filter mit Alter in Tagen, Frist bis zur Zwangsabschaltung und Knopf „Filter getauscht“
- **Kältekreis und Antriebe** (`refrigerant`): Kreislauf-Temperaturen sowie Kompressor- und Ventilator-Drehzahlen
- **Verlauf**, **Laufzeit** und **Energie** (`history`, `runtime`, `energy`)

**Meldungen** (Notbetrieb, Einfrierschutz, Systemfehler, Filter fällig, Schreibfehler) erscheinen immer oben, sobald etwas nicht stimmt.

**Voreinstellungen** (`preset`): `compact` (Überblick und Bedienung in einer Karte), `standard` (zusätzlich Schema, Räume, Warmwasser und Wartung; Vorgabe für neue Karten) und `all` (zusätzlich Kältekreis, Verlauf, Laufzeit, Energie). **Tabs:** `layout: tabs` zeigt die Karte als eine Karte mit Kopf (Zustand, Betriebsart, Lüfterstufe) und Tabs Überblick, Räume, Warmwasser, Wartung und Verlauf; welche Tabs erscheinen, folgt aus den gewählten Bereichen. In schmalen Karten zeigt die Tab-Leiste nur Symbole. Eine eigene Liste `sections` ersetzt die Voreinstellung. Die Bereiche erscheinen in der Reihenfolge der Liste (im Karten-Editor unter „Reihenfolge“ per Ziehen sortierbar); Überblick und Bedienung bleiben dabei eine Karte an der Stelle des Überblicks. Im Layout `tabs` sind die Tabs fest gruppiert, innerhalb eines Tabs gilt die Reihenfolge der Liste (z. B. `operation` vor `overview` stellt die Bedienung über die Kennzahlen). Die älteren Namen `heatpump`, `kpi` (jetzt Überblick), `mode`, `fan`, `quick` (jetzt Bedienung) und `air` (jetzt Schema) gelten weiter und werden umgesetzt; `alerts` entfällt (die Meldungen schaltet `show_alerts`).

Was die Anlage nicht liefert (z. B. Leistungsaufnahme oder Außentemperatur), wird ausgeblendet. Die Karte lässt sich im Karten-Editor grafisch konfigurieren. Sensoren (Leistung, Energie, Außentemperatur, PTC) kommen aus den Optionen der Integration; im YAML der Karte lassen sie sich weiterhin überschreiben.

`outdoor_side`, `power_entity`, `energy_entity` und `outdoor_entity` lassen sich auch einmal zentral in den **Optionen der Integration** (Konfigurieren) einstellen, ebenso das Filter-Intervall und ein optionaler Umluftfilter und gelten dann für alle Browser, Karte und Seitenpanel. Eine Angabe in der Karte hat Vorrang.

| Option | Standard | Bedeutung |
|---|---|---|
| `outdoor_side` | Integration (`left`) | `left` oder `right`: auf welcher Seite des Wärmetauschers Frischluft/Fortluft liegen |
| `power_entity` | Integration | eigene Entität für die Leistungsaufnahme (z. B. Shelly) statt des Gerätesensors |
| `energy_entity` | Integration | eigener Energiezähler (Wh/kWh/MWh): Die Energie-Karte zeigt dann den gemessenen Verbrauch statt einer Schätzung aus der Leistung |
| `ptc_power_entity`, `ptc_energy_entity` | Integration | eigener Leistungssensor und Energiezähler (Wh/kWh/MWh) für **alle PTC-Elemente zusammen**: Das Panel zeigt sie in Diagnose, Verlauf und Räume, die Karte im Überblick und in den Räumen (das Gerät misst das nicht selbst) |
| `outdoor_entity` | Integration | eigene Entität für die Außentemperatur statt des Gerätesensors |
| `preset` | `standard` | `compact`, `standard` oder `all` (siehe oben) |
| `layout` | `stacked` | `stacked` (Bereiche untereinander) oder `tabs` (siehe oben) |
| `sections` | – | eigene Liste der Bereiche in eigener Reihenfolge (`overview`, `operation`, `schema`, `rooms`, `hotwater`, `status`, `refrigerant`, `history`, `runtime`, `energy`); ersetzt die Voreinstellung |
| `title` | `Proxon FWT` | Titel im Kopf der Karte |
| `show_state` | `true` | `false` blendet im Kopf Zustand, Betriebsart/Lüfterstufe und die Hinweis-Chips aus (nur der Titel bleibt) |
| `show_alerts` | `true` | `false` blendet die Meldungen oben aus |
| `overview_tiles` | alle | Kennzahlen im Überblick und ihre Reihenfolge: `supply`, `extract`, `fresh`, `power`, `ptc` |
| `default_tab` | erster Tab | Tab beim Laden im Layout `tabs`: `overview`, `rooms`, `hotwater`, `maintenance`, `history` |
| `history_range` | `24h` | Zeitraum des Verlaufs beim Laden: `24h`, `7d`, `30d`, `1y` |
| `rooms` | alle | der Bereich Räume zeigt nur diese Räume, in dieser Reihenfolge (Raumname wie in HA oder `climate`-Entity); PTC, Hinweise und Verlauf zählen weiter alle Räume |
| `rooms_view` | `tiles` | Ansicht der Räume beim Laden: `tiles` oder `list` |
| `merge_operation` | `true` | `false` zeigt die Bedienung als eigene Karte an ihrer Stelle in der Liste statt unter dem Überblick (Layout `stacked`) |
| `operation_items` | alle | Elemente der Bedienung: `mode` (Betriebsart), `fan` (Lüfterstufe), `rpm` (Drehzahl), `intensive`, `restore` (Stufe wiederherstellen samt Wunschstufe), `ptc_fan`, `boost` (Stoßlüften), `cooling` |
| `schema_view` | `auto` | Anlagenschema: `auto` (unter 620 px vereinfacht), `simple` (Luftwege und Werte als Kacheln) oder `full` |
| `history_metric` | erste | Kurve beim Laden des Verlaufs: `all`, `temp`, `circuit`, `drives`, `power`, `ptc`, `eff`, `co2`, `rf` |
| `history_metrics` | alle | welche dieser Kurven der Verlauf anbietet (auch für die Ansicht `all`) |
| `hotwater` | alle | nur diese Warmwasser-Wärmepumpen, in dieser Reihenfolge (Gerätename oder `water_heater`-Entity) |
| `hotwater_items` | alle | Teile des Bereichs Warmwasser: `scale` (Skala), `targets` (Sollwerte), `day` (Tagesband), `control` (Regelungsschalter) |
| `max_compressor_rpm` | `6000` | Drehzahl, bei der der Kompressor-Ring voll ist |
| `device_id` | – | nur bei mehreren Anlagen: Geräte-ID des zentralen Geräts |

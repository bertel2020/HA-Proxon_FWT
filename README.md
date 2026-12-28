<p align="center">
  <img src="https://raw.githubusercontent.com/bertel2020/HA-Proxon_FWT/main/brands/logo.png" alt="Proxon FWT" width="160">
</p>

<h1 align="center">Proxon FWT (Modbus)</h1>

<p align="center"><a href="https://bertel2020.github.io/projects/proxon-fwt.html">Projektseite</a> · <a href="https://bertel2020.github.io/">Alle Home-Assistant-Projekte</a></p>

<p align="center">
  Home-Assistant-Integration für die Proxon FWT Frischluftwärmetechnik – per Modbus TCP oder RTU, komplett über die Oberfläche einrichtbar.
</p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS Custom"></a>
  <a href="https://www.home-assistant.io/"><img src="https://img.shields.io/badge/Home%20Assistant-Custom%20Integration-18BCF2.svg?logo=home-assistant&logoColor=white" alt="Home Assistant"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/releases"><img src="https://img.shields.io/github/v/release/bertel2020/HA-Proxon_FWT?sort=semver&include_prereleases" alt="Release"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml/badge.svg" alt="hassfest"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml/badge.svg" alt="HACS"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bertel2020/HA-Proxon_FWT" alt="Lizenz"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/bertel2020"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee"></a>
  <a href="https://ko-fi.com/bertel2020"><img src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://paypal.me/RobertoMartins"><img src="https://img.shields.io/badge/PayPal-donate-00457C?logo=paypal&logoColor=white" alt="PayPal"></a>
</p>

<p align="center"><em><a href="README.en.md">🇬🇧 English version</a></em></p>

Eine über die Oberfläche konfigurierbare Home-Assistant-Custom-Integration für die **Proxon FWT - Frischluftwärmetechnik** (**FWT 1.0** mit **Modbus-Modul**), die per Modbus mit ihrem **FWT Modbus-Gateway** kommuniziert. Sie nutzt eine vollwertige Config-Entry-Integration: einen Config-Flow, einen gemeinsam genutzten `DataUpdateCoordinator` und typisierte Entities (`climate`, `sensor`, `binary_sensor`, `switch`, `select`) — auf Basis der [modernisierten Modbus-Architektur](https://developers.home-assistant.io/blog/2026/07/05/modernizing-modbus/) von Home Assistant (Einrichtung über einen Config-Entry statt handgeschriebener YAML-Registerlisten, die Verbindung kommt als gemeinsam genutzte Unit von der `modbus`-Integration, Plattformen auf Basis von Entity-Descriptions).

Beide Übertragungsarten werden unterstützt:
- **Modbus TCP** — das Gateway über das Netzwerk erreichbar (z.B. `192.168.x.x:502`).
- **Modbus RTU** — eine direkte USB-zu-Seriell-Verbindung (RS-485), z.B. `/dev/ttyUSB0`.

## Voraussetzungen

- Eine **Proxon FWT 1.0** mit **Modbus-Modul** (dem FWT Modbus-Gateway). Die Integration ist für dieses Gerät und seine Registerbelegung gemacht; andere Geräte oder Generationen sind nicht vorgesehen.
- Home Assistant **2026.9.0** oder neuer (die Integration nutzt die `modbus`-Integration von Home Assistant für die Verbindung).

**Andere Proxon-Generation?** Diese Integration ist für die FWT 1.0 mit Modbus Bridge. Für die FWT 2.0 (FWT 3.0 ungetestet) gibt es [Proxon Control](https://github.com/Olf1337/ha-proxon-control) von Olf1337, das sich wie die Proxon-App verbindet (Device ID und Passwort, lokal im Heimnetz).

## Installation

### Über HACS (empfohlen)

[![HACS-Repository in My Home Assistant öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=bertel2020&repository=HA-Proxon_FWT&category=integration)
[![Proxon FWT (Modbus) zu My Home Assistant hinzufügen](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=proxon_modbus)

1. Über den ersten Button das Proxon-FWT-Repository in HACS öffnen.
2. **Proxon FWT (Modbus)** herunterladen und Home Assistant neu starten.
3. Über den zweiten Button die Integration hinzufügen. Alternativ in Home
   Assistant **Einstellungen → Geräte & Dienste → Integration hinzufügen →
   Proxon FWT (Modbus)** öffnen.

Falls der erste Button nicht funktioniert, in HACS unter **Integrationen →
Benutzerdefinierte Repositories**
`https://github.com/bertel2020/HA-Proxon_FWT` als Kategorie **Integration**
eintragen.

### Manuell

Das Verzeichnis `custom_components/proxon_modbus` nach
`/config/custom_components/proxon_modbus` kopieren und Home Assistant neu
starten.

## Einrichtung

Einstellungen → Geräte & Dienste → Integration hinzufügen → **Proxon FWT (Modbus)**.

1. **Netzwerk (Modbus TCP)** oder **USB / RS-485 (Modbus RTU)** wählen.
   - TCP: Host/IP, Port (Standard `502`), Modbus-Unit-ID (Standard `10`).
   - RTU: serielle Schnittstelle, Baudrate (Standard `9600`), Datenbits (`8`), Parität (Standard `E`/Even), Stopbits (`1`), Modbus-Unit-ID.
2. Anzahl der Räume (1–16) und externen CO₂-/Feuchtesensoren (0–5) festlegen, für die Entities angelegt werden, ob am Gerät überhaupt **Kühlen verfügbar** ist (siehe [Kühlen verfügbar](docs/de/entities.md#kühlen-verfügbar--manuelle-einstellung-als-hauptschalter)) und auf welcher **Seite die Außenluft** liegt (Frischluft und Fortluft; das dreht das Schema in Karte und Panel).
3. **Räume benennen:** Der nächste Schritt zeigt für jeden Raum ein Namensfeld und einen optionalen **Bereich** von Home Assistant. Vorgeschlagen werden die Namen, die schon vorhanden sind (bei einer bestehenden Einrichtung die bisherigen), und ein Bereich mit passendem Namen. Ein leerer Raumname überspringt einen nicht verbauten Raum. Hier lassen sich auch CO₂-/Feuchtesensoren einem Raum zuordnen.
4. Später über den **Konfigurieren**-Button (Optionen) der Integration dasselbe Formular erneut öffnen, Anzahl, Abfrageintervall, Kühlverfügbarkeit, Außenseite, Filter-Intervall (in Tagen, Standard 180), einen optionalen Umluftfilter, die Standarddauer des Stoßlüftens (30 Minuten) sowie eigene Leistungs- und Außentemperatursensoren (und im Namen-Schritt eigene CO₂-/Feuchtesensoren pro Raum) ändern, ohne die Integration neu einzurichten. Host, Port, serielle Parameter und Unit-ID lassen sich über ⋮ → **Neu konfigurieren** ändern.

## Funktionen

- **[Seitenpanel](docs/de/panel.md)** mit Übersicht, Anlagenschema, Räumen, Warmwasser, Verlauf, Diagnose und Suche
- **[Dashboard-Karte](docs/de/karte.md)** `custom:proxon-fwt-card`, im Editor einstellbar
- **[Entities](docs/de/entities.md)** für die Anlage und je Raum (`climate`, `sensor`, `binary_sensor`, `switch`, `select`, `button`)
- **[Filter, Stoßlüften und Blueprints](docs/de/betrieb.md):** Frist bis zur Zwangsabschaltung, Stoßlüften mit Timer, vier Automatisierungs-Vorlagen
- **[Legionellenschutz](docs/de/betrieb.md#legionellenschutz-trinkwasser-wärmepumpe)** für eine angelegte Trinkwasser-Wärmepumpe (standardmäßig aus)

## Seitenpanel

Die Integration legt in der Seitenleiste den Eintrag **Proxon FWT** an. Alles dazu: [Seitenpanel](docs/de/panel.md).

![Seitenpanel (hell)](docs/images/panel-light.png)
![Räume](docs/images/panel-rooms.png)
![Warmwasser](docs/images/panel-hotwater.png)

*Mit Beispieldaten: Übersicht, Räume und Warmwasser.*

## Dashboard-Karte

Die Karte wird automatisch geladen. Bereiche und Optionen: [Dashboard-Karte](docs/de/karte.md).

```yaml
type: custom:proxon-fwt-card
```

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/card-compact.png" alt="Karte, Voreinstellung compact"></td>
    <td width="33%" valign="top"><img src="docs/images/card-tabs.png" alt="Karte, Layout tabs"></td>
    <td width="33%" valign="top"><img src="docs/images/card-standard.png" alt="Karte, Voreinstellung standard"></td>
  </tr>
</table>

Von links: `preset: compact`, `layout: tabs`, `preset: standard` (mit Beispieldaten).

## Dokumentation

| Seite | Inhalt |
|---|---|
| [Seitenpanel](docs/de/panel.md) | Ansichten, Suche, Einstellungen, Hinweise, Rückwärmzahl und Bypass |
| [Dashboard-Karte](docs/de/karte.md) | Bereiche, Voreinstellungen und alle Optionen der Karte |
| [Entities](docs/de/entities.md) | Alle Entities mit Beschreibung, „Kühlen verfügbar“ |
| [Betrieb](docs/de/betrieb.md) | Filter und Wartung, Stoßlüften, Blueprints |
| [Technik](docs/de/technik.md) | Registerbelegung, Soll und Ist, Migration von der YAML-Einrichtung |

## Mitwirken

Siehe [CONTRIBUTING.md](CONTRIBUTING.md).

## Änderungsprotokoll

Siehe [CHANGELOG.md](CHANGELOG.md).

## Haftungsausschluss

Dies ist eine unabhängige, community-entwickelte Integration. Sie steht in keiner Verbindung zu Proxon oder anderen Herstellern der angesprochenen Hardware und wird von diesen weder unterstützt noch empfohlen. Die zugrunde liegende Registerbelegung wurde unabhängig ermittelt und kann für dein konkretes Gerät oder deine Firmware-Version unvollständig oder ungenau sein.

Diese Integration kann Werte auf echte Heizungs- und Lüftungshardware schreiben. Sie wird **"wie besehen", ohne jegliche Gewährleistung** bereitgestellt (siehe [LICENSE](LICENSE)) — die Nutzung erfolgt auf eigenes Risiko; überprüfe ihr Verhalten an deiner eigenen Anlage, bevor du dich darauf verlässt, und setze sie nicht in sicherheitskritischem Zusammenhang ein.

## Markenhinweis

„Proxon“ sowie alle sonstigen in diesem Repository genannten Produkt- und Firmennamen sind Marken oder eingetragene Marken ihrer jeweiligen Inhaber. Ihre Nennung dient ausschließlich der Beschreibung, mit welcher Hardware diese Integration kompatibel ist, und impliziert keine Zugehörigkeit, Empfehlung oder Unterstützung durch die jeweiligen Markeninhaber. „Home Assistant“ ist eine Marke der Open Home Foundation.

## Copyright & Lizenz

Copyright © 2026 bertel2020. Lizenziert unter der [MIT-Lizenz](LICENSE).

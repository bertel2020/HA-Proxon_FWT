<p align="center">
  <img src="https://raw.githubusercontent.com/bertel2020/HA-Proxon_FWT/main/brands/logo.png" alt="Proxon FWT" width="160">
</p>

<h1 align="center">Proxon FWT (Modbus)</h1>

<p align="center">
  Home Assistant integration for the Proxon FWT heat-recovery ventilation unit – via Modbus TCP or RTU, fully configurable from the UI.
</p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS Custom"></a>
  <a href="https://www.home-assistant.io/"><img src="https://img.shields.io/badge/Home%20Assistant-Custom%20Integration-18BCF2.svg?logo=home-assistant&logoColor=white" alt="Home Assistant"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/releases"><img src="https://img.shields.io/github/v/release/bertel2020/HA-Proxon_FWT?sort=semver&include_prereleases" alt="Release"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hassfest.yaml/badge.svg" alt="hassfest"></a>
  <a href="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml"><img src="https://github.com/bertel2020/HA-Proxon_FWT/actions/workflows/hacs.yaml/badge.svg" alt="HACS"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bertel2020/HA-Proxon_FWT" alt="License"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/bertel2020"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee"></a>
  <a href="https://ko-fi.com/bertel2020"><img src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://paypal.me/RobertoMartins"><img src="https://img.shields.io/badge/PayPal-donate-00457C?logo=paypal&logoColor=white" alt="PayPal"></a>
</p>

<p align="center"><em><a href="README.md">🇩🇪 Deutsche Version</a></em></p>

A UI-configurable Home Assistant custom integration for the **Proxon FWT - Frischluftwärmetechnik** ventilation unit (**FWT 1.0** with the **Modbus module**), talking Modbus to its **FWT Modbus gateway**. It uses a proper config-entry integration: a config flow, a shared `DataUpdateCoordinator`, and typed entities (`climate`, `sensor`, `binary_sensor`, `switch`, `select`) — built on Home Assistant's [modernized Modbus architecture](https://developers.home-assistant.io/blog/2026/07/05/modernizing-modbus/) (config-entry setup instead of hand-written YAML register maps, the connection is a shared unit provided by the `modbus` integration, entity-description-driven platforms).

Both transports are supported:
- **Modbus TCP** — the gateway reachable over the network (e.g. `192.168.x.x:502`).
- **Modbus RTU** — a direct USB-to-serial (RS-485) connection, e.g. `/dev/ttyUSB0`.

## Requirements

- A **Proxon FWT 1.0** with the **Modbus module** (the FWT Modbus gateway). The integration is built for this unit and its register map; other devices or generations are not supported.
- Home Assistant **2026.9.0** or newer (the integration uses Home Assistant's `modbus` integration for the connection).

**Different Proxon generation?** This integration is for the FWT 1.0 with the Modbus Bridge. For the FWT 2.0 (FWT 3.0 untested) there is [Proxon Control](https://github.com/Olf1337/ha-proxon-control) by Olf1337, which connects the way the Proxon app does (device ID and password, locally on your network).

## Installation

### Via HACS (recommended)

[![Open the HACS repository in My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=bertel2020&repository=HA-Proxon_FWT&category=integration)
[![Add Proxon FWT (Modbus) via My Home Assistant](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=proxon_modbus)

1. Use the first button to open the Proxon FWT repository in HACS.
2. Download **Proxon FWT (Modbus)** and restart Home Assistant.
3. Use the second button to add the integration. Alternatively, in Home
   Assistant open **Settings → Devices & Services → Add Integration →
   Proxon FWT (Modbus)**.

If the first button doesn't work, add `https://github.com/bertel2020/HA-Proxon_FWT`
under HACS → **Integrations → Custom repositories** with category
**Integration**.

### Manual

Copy the `custom_components/proxon_modbus` directory to
`/config/custom_components/proxon_modbus` and restart Home Assistant.

## Setup

Settings → Devices & Services → Add Integration → **Proxon FWT (Modbus)**.

1. Choose **Network (Modbus TCP)** or **USB / RS-485 (Modbus RTU)**.
   - TCP: host/IP, port (default `502`), Modbus unit ID (default `10`).
   - RTU: serial device path, baud rate (default `9600`), data bits (`8`), parity (default `E`/Even), stop bits (`1`), Modbus unit ID.
2. Choose how many rooms (1–16) and external CO₂/humidity sensors (0–5) to create entities for, whether the unit supports **cooling at all** (see [Cooling available](docs/en/entities.md#cooling-available--a-manual-setting-as-the-master-switch)), and which **side the outdoor air** is on (fresh and exhaust air; this turns the diagram in the card and panel).
3. **Name the rooms:** the next step shows a name field and an optional Home Assistant **area** for every room. The names that already exist are suggested (for an existing setup the current ones), along with an area of the same name. An empty room name skips a room that is not installed. CO₂/humidity sensors can be assigned to a room here, too.
4. Later, open the same form again with the integration's **Configure** button (Options) to change the counts, polling interval, cooling availability, outdoor side, filter interval (in days, default 180), an optional recirculation filter, the default duration of the boost ventilation (30 minutes) and own power and outdoor temperature sensors (and, in the names step, own CO₂/humidity sensors per room), without re-adding the integration. Host, port, serial parameters and unit ID can be changed via ⋮ → **Reconfigure**.

## Features

- **[Side panel](docs/en/panel.md)** with overview, unit diagram, rooms, hot water, history, diagnostics and search
- **[Dashboard card](docs/en/card.md)** `custom:proxon-fwt-card`, configurable in the editor
- **[Entities](docs/en/entities.md)** for the unit and per room (`climate`, `sensor`, `binary_sensor`, `switch`, `select`, `button`)
- **[Filter, boost ventilation and blueprints](docs/en/operation.md):** time left before the forced shutdown, boost with a timer, four automation blueprints
- **[Legionella protection](docs/en/operation.md#legionella-protection-hot-water-heat-pump)** for a hot water heat pump set up in the integration (off by default)

## Side panel

The integration adds a **Proxon FWT** entry to the sidebar. Everything about it: [Side panel](docs/en/panel.md).

![Side panel (light)](docs/images/panel-light.png)
![Rooms](docs/images/panel-rooms.png)
![Hot water](docs/images/panel-hotwater.png)

*With sample data (German interface): overview, rooms and hot water.*

## Dashboard card

The card is loaded automatically. Sections and options: [Dashboard card](docs/en/card.md).

```yaml
type: custom:proxon-fwt-card
```

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/card-compact.png" alt="Card, compact preset"></td>
    <td width="33%" valign="top"><img src="docs/images/card-tabs.png" alt="Card, tabs layout"></td>
    <td width="33%" valign="top"><img src="docs/images/card-standard.png" alt="Card, standard preset"></td>
  </tr>
</table>

From left: `preset: compact`, `layout: tabs`, `preset: standard` (sample data, German interface).

## Documentation

| Page | Content |
|---|---|
| [Side panel](docs/en/panel.md) | Views, search, settings, hints, heat recovery and bypass |
| [Dashboard card](docs/en/card.md) | Sections, presets and all card options |
| [Entities](docs/en/entities.md) | All entities with a description, “Cooling available” |
| [Operation](docs/en/operation.md) | Filter and maintenance, boost ventilation, blueprints |
| [Technical details](docs/en/technical.md) | Register map, target vs. actual, migrating from YAML |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Changelog

See [CHANGELOG.en.md](CHANGELOG.en.md).

## Disclaimer

This is an independent, community-built integration. It is not affiliated with, endorsed by, or supported by Proxon or any other manufacturer of the hardware it talks to. The register map it relies on was arrived at independently and may be incomplete or imprecise for your specific unit or firmware version.

This integration can write values to real heating and ventilation hardware. It is provided **"as is", without warranty of any kind** (see [LICENSE](LICENSE)) — use it at your own risk, verify its behavior against your own installation before relying on it, and do not use it in any safety-critical capacity.

## Trademark Notice

"Proxon" and any other product or company names mentioned in this repository are trademarks or registered trademarks of their respective owners. Their use here is solely to describe what hardware this integration is compatible with, and does not imply any affiliation, endorsement, or sponsorship by the respective trademark holders. "Home Assistant" is a trademark of the Open Home Foundation.

## Copyright & License

Copyright © 2026 bertel2020. Licensed under the [MIT License](LICENSE).

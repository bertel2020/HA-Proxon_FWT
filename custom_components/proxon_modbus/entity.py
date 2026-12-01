"""Common base entities for the Proxon FWT integration.

Entities attach to one of two Home Assistant devices: a single central
device for the FWT unit itself (device-level sensors, switches, selects),
and one device per configured room (climate, PTC state/enable, mid-room
temperature), linked to the central device (`via_device_id`) so they show
up grouped underneath it.
"""
from __future__ import annotations

from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, MANUFACTURER, MODEL
from .coordinator import ProxonModbusCoordinator


class BoostServiceGuard:
    """The start_boost entity service is offered for every Proxon switch; only the boost switch implements it.

    Mixed into every other switch so the call ends in a translated error instead of an AttributeError.
    """

    async def async_start_boost_service(self, minutes: int | None = None) -> None:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="boost_wrong_switch")


def central_device_info(entry_id: str, device_name: str) -> DeviceInfo:
    """DeviceInfo for the FWT's single central device."""
    return DeviceInfo(
        identifiers={(DOMAIN, entry_id)},
        name=device_name,
        manufacturer=MANUFACTURER,
        model=MODEL,
    )


def room_device_info(
    entry_id: str, room_index: int, room_name: str, central_device_id: str | None
) -> DeviceInfo:
    """DeviceInfo for a single room's own device, linked to the central one."""
    info = DeviceInfo(
        identifiers={(DOMAIN, f"{entry_id}_room_{room_index}")},
        name=room_name,
        manufacturer=MANUFACTURER,
        model=MODEL,
    )
    if central_device_id is not None:
        info["via_device_id"] = central_device_id
    return info


class ProxonEntity(CoordinatorEntity[ProxonModbusCoordinator]):
    """Base entity shared by the central and room entity variants."""

    _attr_has_entity_name = True

    # Register blocks (coordinator.BLOCK_*) this entity's value depends on; it
    # is unavailable while any of them failed to read.
    _blocks: frozenset[str] = frozenset()

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        unique_id_suffix: str,
        device_info: DeviceInfo,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._attr_unique_id = f"{entry_id}_{unique_id_suffix}"
        self._attr_device_info = device_info

    @property
    def available(self) -> bool:
        return super().available and not (
            self._blocks & self.coordinator.data.failed
        )


class ProxonCentralEntity(ProxonEntity):
    """An entity tied to the FWT's central device (device-level functions)."""

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        device_name: str,
        unique_id_suffix: str,
    ) -> None:
        super().__init__(
            coordinator,
            entry_id,
            unique_id_suffix,
            central_device_info(entry_id, device_name),
        )


class ProxonRoomEntity(ProxonEntity):
    """An entity tied to a single room's own device.

    Each room gets its own Home Assistant device (named after the room) so
    its entities are grouped separately from the FWT's central functions,
    linked back to the central device (`via_device_id`).
    """

    def __init__(
        self,
        coordinator: ProxonModbusCoordinator,
        entry_id: str,
        room_index: int,
        room_name: str,
        unique_id_suffix: str,
    ) -> None:
        super().__init__(
            coordinator,
            entry_id,
            unique_id_suffix,
            room_device_info(entry_id, room_index, room_name, coordinator.central_device_id),
        )
        self._room_index = room_index

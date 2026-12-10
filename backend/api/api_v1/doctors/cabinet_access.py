from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from common.enums.enums_db import AppointmentStatus
from core.config import settings
from core.models import Appointment, Cabinet, Doctor, DoctorCabinet


async def lock_doctor(session: AsyncSession, doctor_id: int) -> Doctor:
    doctor = await session.get(Doctor, doctor_id, with_for_update=True)
    if doctor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")
    return doctor


async def lock_cabinet(session: AsyncSession, cabinet_id: int) -> Cabinet:
    cabinet = await session.get(Cabinet, cabinet_id, with_for_update=True)
    if cabinet is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cabinet not found")
    return cabinet


async def is_cabinet_allowed(
    session: AsyncSession, doctor_id: int, cabinet_id: int
) -> bool:
    assignment = await session.get(DoctorCabinet, (doctor_id, cabinet_id))
    return assignment is not None


async def require_allowed_cabinet(
    session: AsyncSession, doctor_id: int, cabinet_id: int
) -> None:
    if not await is_cabinet_allowed(session, doctor_id, cabinet_id):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Cabinet is not assigned to this doctor",
        )


async def get_doctor_cabinet_ids(session: AsyncSession, doctor_id: int) -> list[int]:
    stmt = (
        select(DoctorCabinet.cabinet_id)
        .where(DoctorCabinet.doctor_id == doctor_id)
        .order_by(DoctorCabinet.cabinet_id)
    )
    return list(await session.scalars(stmt))


async def get_assigned_cabinets(session: AsyncSession, doctor_id: int) -> list[Cabinet]:
    stmt = (
        select(Cabinet)
        .join(DoctorCabinet, DoctorCabinet.cabinet_id == Cabinet.id)
        .where(DoctorCabinet.doctor_id == doctor_id)
        .order_by(Cabinet.number, Cabinet.id)
    )
    return list(await session.scalars(stmt))


async def replace_doctor_cabinets(
    session: AsyncSession, doctor_id: int, cabinet_ids: list[int]
) -> list[int]:
    await lock_doctor(session, doctor_id)
    requested_ids = set(cabinet_ids)
    current_ids = set(await get_doctor_cabinet_ids(session, doctor_id))
    added_ids = requested_ids - current_ids
    removed_ids = current_ids - requested_ids

    if added_ids:
        cabinets = select(Cabinet.id).where(Cabinet.id.in_(added_ids))
        existing_ids = set(
            await session.scalars(cabinets.order_by(Cabinet.id).with_for_update())
        )
        if missing_ids := sorted(added_ids - existing_ids):
            raise HTTPException(
                status.HTTP_404_NOT_FOUND, f"Cabinets not found: {missing_ids}"
            )

    if removed_ids:
        future_appointment = select(Appointment.id).where(
            Appointment.doctor_id == doctor_id,
            Appointment.cabinet_id.in_(removed_ids),
            Appointment.ends_at > datetime.now(tz=settings.timezone.europe_moscow),
            Appointment.status.in_(
                (AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED)
            ),
        )
        if await session.scalar(future_appointment.limit(1)) is not None:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Cannot remove a cabinet with upcoming appointments",
            )
        await session.execute(
            delete(DoctorCabinet).where(
                DoctorCabinet.doctor_id == doctor_id,
                DoctorCabinet.cabinet_id.in_(removed_ids),
            )
        )

    session.add_all(
        DoctorCabinet(doctor_id=doctor_id, cabinet_id=cabinet_id)
        for cabinet_id in added_ids
    )
    await session.commit()
    return sorted(requested_ids)

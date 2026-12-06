from typing import Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from core.models import Doctor, User, DoctorSpecialization

from .schemas import DoctorAdminCreate, DoctorCreate, DoctorUpdate, DoctorUpdatePartial


async def orm_create_doctor(
    session: AsyncSession, doctor_create: DoctorCreate | DoctorAdminCreate, user_id: int
) -> Doctor | None:
    doctor = Doctor(
        user_id=user_id,
        bio=doctor_create.bio,
        experience_years=doctor_create.experience_years,
        photo_url=doctor_create.photo_url,
        is_active=doctor_create.is_active,
    )
    doctor_specializations = [
        DoctorSpecialization(doctor_id=user_id, specialization_id=s_id)
        for s_id in doctor_create.specializations_ids
    ]
    session.add(doctor)
    session.add_all(doctor_specializations)
    await session.commit()
    await session.flush()
    return await orm_get_doctor(session=session, doctor_id=doctor.user_id)


async def orm_get_doctors(
    session: AsyncSession, specialization_id: int | None, is_active: bool | None = None
) -> Sequence[Doctor]:
    stmt = (
        select(Doctor)
        .join(User, User.id == Doctor.user_id)
        .options(
            selectinload(Doctor.user).selectinload(User.role),
            selectinload(Doctor.specializations).selectinload(
                DoctorSpecialization.specialization
            ),
        )
        .order_by(User.full_name)
    )
    if specialization_id:
        stmt = stmt.join(
            DoctorSpecialization, DoctorSpecialization.doctor_id == Doctor.user_id
        ).where(DoctorSpecialization.specialization_id == specialization_id)
    if is_active:
        stmt = stmt.where(Doctor.is_active == is_active)
    result = await session.scalars(stmt)
    return result.all()


async def orm_get_doctor(
    session: AsyncSession, doctor_id: int, is_active: bool | None = None
) -> Doctor | None:
    stmt = (
        select(Doctor)
        .join(DoctorSpecialization, DoctorSpecialization.doctor_id == Doctor.user_id)
        .options(
            joinedload(Doctor.user),
            selectinload(Doctor.specializations).selectinload(
                DoctorSpecialization.specialization
            ),
        )
        .where(Doctor.user_id == doctor_id)
        .order_by(DoctorSpecialization.specialization_id)
    )
    if is_active:
        stmt = stmt.where(Doctor.is_active == is_active)
    return await session.scalar(stmt)


async def orm_update_doctor(
    session: AsyncSession,
    doctor: Doctor,
    doctor_update: DoctorUpdate | DoctorUpdatePartial,
    partial: bool = False,
) -> Doctor | None:
    for name, value in doctor_update.model_dump(exclude_unset=partial).items():
        setattr(doctor, name, value)
    if doctor_update.specializations_ids:
        doctor.specializations = [
            DoctorSpecialization(specialization_id=sid)
            for sid in doctor_update.specializations_ids
        ]
    await session.commit()
    return await orm_get_doctor(session=session, doctor_id=doctor.user_id)


async def orm_delete_doctor(session: AsyncSession, doctor: Doctor):
    await session.delete(doctor)
    await session.commit()

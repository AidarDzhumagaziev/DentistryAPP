from logging import getLogger
from typing import Annotated

from fastapi import APIRouter, Path, status, Depends, HTTPException

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.api_v1.appointments.crud import orm_get_appointments_by_doctor_id
from api.api_v1.appointments.schemas import AppointmentAdminRead, AppointmentDoctorRead
from api.api_v1.auth.validation import require_role
from api.api_v1.cabinets.schemas import CabinetRead
from api.api_v1.schedules.crud import (
    orm_get_schedule_exceptions_by_doctor_id,
    orm_get_work_schedules,
)
from api.api_v1.schedules.schemas import ScheduleExceptionRead, WorkScheduleRead
from common.enums.enums_db import RoleType

from .schemas import (
    DoctorCabinets,
    DoctorCreate,
    DoctorProfileRead,
    DoctorProfileUpdate,
    DoctorProfileUserRead,
    DoctorRead,
    DoctorUpdate,
    DoctorUpdatePartial,
)
from .crud import (
    orm_create_doctor,
    orm_get_doctor,
    orm_update_doctor,
    orm_delete_doctor,
)
from .dependecies import doctor_by_id, get_all_doctors
from .cabinet_access import (
    get_assigned_cabinets,
    get_doctor_cabinet_ids,
    replace_doctor_cabinets,
)

from core.db_helper import db_helper
from core.models import Doctor, User

logger = getLogger(__name__)

router = APIRouter(tags=["Doctors"])


@router.post(
    "/",
    response_model=DoctorRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def create_doctor(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_create: DoctorCreate,
):
    try:
        doctor = await orm_create_doctor(
            session=session, doctor_create=doctor_create, user_id=doctor_create.user_id
        )
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Doctor for this user already exists",
        )
    return doctor


@router.get("/", response_model=list[DoctorRead])
async def get_doctors(
    doctors: list[DoctorRead] = Depends(get_all_doctors),
):
    return doctors


async def read_doctor_profile(
    session: AsyncSession, doctor: Doctor
) -> DoctorProfileRead:
    profile = DoctorRead.model_validate(doctor, from_attributes=True)
    cabinets = await get_assigned_cabinets(session, doctor.user_id)
    return DoctorProfileRead(
        **profile.model_dump(exclude={"user"}),
        user=DoctorProfileUserRead.model_validate(doctor.user, from_attributes=True),
        cabinets=[
            CabinetRead.model_validate(cabinet, from_attributes=True)
            for cabinet in cabinets
        ],
    )


@router.get("/me/", response_model=DoctorProfileRead)
async def get_my_doctor_profile(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    user: User = Depends(require_role(RoleType.DOCTOR)),
):
    doctor = await orm_get_doctor(session, user.id)
    if doctor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")
    return await read_doctor_profile(session, doctor)


@router.patch("/me/", response_model=DoctorProfileRead)
async def update_my_doctor_profile(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    profile_update: DoctorProfileUpdate,
    user: User = Depends(require_role(RoleType.DOCTOR)),
):
    doctor = await orm_get_doctor(session, user.id, for_update=True)
    if doctor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")
    changes = profile_update.model_dump(exclude_unset=True)
    contact_fields = {"full_name", "email", "phone"}
    if contact_fields.intersection(changes):
        await session.refresh(
            user, ["full_name", "email", "phone"], with_for_update=True
        )
    for field, value in changes.items():
        setattr(user if field in contact_fields else doctor, field, value)

    try:
        await session.flush()
    except IntegrityError as error:
        constraint = getattr(error.orig.__cause__, "constraint_name", None)
        details = {
            "uq_users_email": "Email already registered",
            "uq_users_phone": "Phone already registered",
        }
        if constraint not in details:
            raise
        await session.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, details[constraint]) from error

    profile = await read_doctor_profile(session, doctor)
    await session.commit()
    return profile


@router.get("/{doctor_id}/", response_model=DoctorRead)
async def get_doctor(doctor: Doctor = Depends(doctor_by_id)):
    return doctor


@router.get(
    "/{doctor_id}/cabinets/",
    response_model=DoctorCabinets,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def get_doctor_cabinets(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_id: Annotated[int, Path(gt=0)],
):
    if await session.get(Doctor, doctor_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")
    return DoctorCabinets(cabinet_ids=await get_doctor_cabinet_ids(session, doctor_id))


@router.put(
    "/{doctor_id}/cabinets/",
    response_model=DoctorCabinets,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def update_doctor_cabinets(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_id: Annotated[int, Path(gt=0)],
    cabinets: DoctorCabinets,
):
    cabinet_ids = await replace_doctor_cabinets(session, doctor_id, cabinets.cabinet_ids)
    return DoctorCabinets(cabinet_ids=cabinet_ids)


@router.get("/{doctor_id}/work_schedules", response_model=list[WorkScheduleRead])
async def get_all_the_work_schedules(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_id: Annotated[int, Path],
):
    return await orm_get_work_schedules(session=session, doctor_id=doctor_id)


@router.get(
    "/{doctor_id}/schedules_exception", response_model=list[ScheduleExceptionRead]
)
async def get_all_the_schedule_exception(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_id: Annotated[int, Path],
):
    return await orm_get_schedule_exceptions_by_doctor_id(
        session=session, doctor_id=doctor_id
    )


@router.put(
    "/{doctor_id}/",
    response_model=DoctorRead,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def update_doctor(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_update: DoctorUpdate,
    doctor: Doctor = Depends(doctor_by_id),
):
    try:
        updated_doctor = await orm_update_doctor(
            session=session, doctor=doctor, doctor_update=doctor_update
        )
    except IntegrityError:
        logger.error(f"Doctor {doctor.user_id} not found")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Doctor not found"
        )
    return updated_doctor


@router.patch(
    "/{doctor_id}/",
    response_model=DoctorRead,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def update_doctor_partial(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor_update: DoctorUpdatePartial,
    doctor: Doctor = Depends(doctor_by_id),
):
    try:
        updated_doctor = await orm_update_doctor(
            session=session, doctor=doctor, doctor_update=doctor_update, partial=True
        )
    except IntegrityError:
        logger.error(f"Doctor {doctor.user_id} not found")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Doctor not found"
        )
    return updated_doctor


@router.delete(
    "/{doctor_id}/",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def delete_doctor(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor: Doctor = Depends(doctor_by_id),
):
    await orm_delete_doctor(session=session, doctor=doctor)


@router.get("/me/appointments", response_model=list[AppointmentDoctorRead])
async def get_own_appointments(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    user: User = Depends(require_role(RoleType.DOCTOR)),
):
    appointments = await orm_get_appointments_by_doctor_id(
        session=session, doctor_id=user.id
    )
    return appointments


@router.get(
    "/{doctor_id}/appointments",
    response_model=list[AppointmentAdminRead],
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def get_appointments_by_doctor_id(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    doctor: Doctor = Depends(doctor_by_id),
):
    appointments = await orm_get_appointments_by_doctor_id(
        session=session, doctor_id=doctor.user_id
    )
    return appointments

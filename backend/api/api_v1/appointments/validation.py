from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from api.api_v1.appointments.crud import (
    orm_get_appointments_by_patient_id_and_datetime,
    orm_get_conflict_between_appointment,
    orm_has_prior_consultation,
)
from api.api_v1.doctors.cabinet_access import (
    lock_cabinet,
    lock_doctor,
    require_allowed_cabinet,
)
from api.api_v1.schedules.crud import (
    orm_get_schedule_exception_by_day,
    orm_get_work_schedule_by_datetime,
)
from api.api_v1.services.crud import orm_get_consultation_service, orm_get_service

from common.enums.enums_db import AppointmentStatus
from core.config import settings
from core.models import Appointment, Cabinet, Doctor, Patient, Service, User, WorkSchedule

from .schemas import AppointmentCreate

async def validate_appointment(
    session: AsyncSession,
    appointment_create: AppointmentCreate,
    patient_id: int,
    existing_appointment: Appointment | None = None,
) -> WorkSchedule:
    starts_at = appointment_create.starts_at.astimezone(settings.timezone.europe_moscow)
    ends_at = appointment_create.ends_at.astimezone(settings.timezone.europe_moscow)
    if starts_at.date() != ends_at.date():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Appointment must start and end on the same workday",
        )

    # Keep the doctor, cabinet and patient locked until the appointment is saved.
    doctor = await lock_doctor(session, appointment_create.doctor_id)
    if not doctor.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")

    if existing_appointment is None:
        service = await orm_get_service(session, appointment_create.service_id)
        if service is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Service not found")
        if ends_at - starts_at != timedelta(minutes=service.duration_min):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Appointment duration must match service duration",
            )
        await check_consultation_for_service(session, service, starts_at, patient_id)
    else:
        service = existing_appointment.service

    schedule = await resolve_work_schedule(
        session, doctor.user_id, starts_at, ends_at
    )
    cabinet = await lock_cabinet(session, schedule.cabinet_id)
    await require_allowed_cabinet(session, doctor.user_id, cabinet.id)
    await session.refresh(doctor, ["specializations"])
    _check_appointment_compatibility(doctor, service, cabinet)

    if await session.get(Patient, patient_id, with_for_update=True) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    if starts_at <= datetime.now(tz=settings.timezone.europe_moscow):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Cannot book appointment in the past"
        )

    await is_slot_available(
        session=session,
        appointment_create=appointment_create,
        cabinet_id=cabinet.id,
        patient_id=patient_id,
        exclude_appointment_id=existing_appointment.id if existing_appointment else None,
    )
    return schedule


async def resolve_work_schedule(
    session: AsyncSession, doctor_id: int, starts_at: datetime, ends_at: datetime
) -> WorkSchedule:
    schedule = await orm_get_work_schedule_by_datetime(
        session=session,
        doctor_id=doctor_id,
        isoweekday=starts_at.isoweekday(),
        start_time=starts_at.time(),
        end_time=ends_at.time(),
    )
    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Doctor is not working at this time",
        )
    return schedule


def _check_appointment_compatibility(
    doctor: Doctor, service: Service, cabinet: Cabinet
) -> None:
    if service.specialization_id not in {
        s.specialization_id for s in doctor.specializations
    }:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Doctor does not provide this service",
        )
    if cabinet.type != service.cabinet_type:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The service cannot be provided in this cabinet",
        )


async def is_slot_available(
    session: AsyncSession,
    appointment_create: AppointmentCreate,
    cabinet_id: int,
    patient_id: int,
    exclude_appointment_id: int | None,
):
    schedule_exception = await orm_get_schedule_exception_by_day(
        session=session,
        doctor_id=appointment_create.doctor_id,
        target_date=appointment_create.starts_at.astimezone(
            settings.timezone.europe_moscow
        ).date(),
    )
    if schedule_exception:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Doctor is unavailable at this time",
        )
    conflict = await orm_get_conflict_between_appointment(
        session=session,
        appointment=appointment_create,
        cabinet_id=cabinet_id,
        exclude_appointment_id=exclude_appointment_id,
    )
    if conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Slot is already booked"
        )
    patient_conflict = await orm_get_appointments_by_patient_id_and_datetime(
        session=session,
        patient_id=patient_id,
        start=appointment_create.starts_at,
        end=appointment_create.ends_at,
        exclude_appointment_id=exclude_appointment_id,
    )
    if patient_conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Patient has appointment in this diaposon",
        )


async def check_consultation_for_service(
    session: AsyncSession, service: Service, starts_at: datetime, patient_id: int
):
    if service.requires_consultation:
        consultation = await orm_get_consultation_service(
            session=session, specialization_id=service.specialization_id
        )
        if not consultation:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Consultation service is not configured",
            )
        has = await orm_has_prior_consultation(
            session=session,
            patient_id=patient_id,
            consultation_service_id=consultation.id,
            before=starts_at,
        )
        if not has:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "code": "CONSULTATION_REQUIRED",
                    "message": "Consultation is required before this service",
                    "consultation_service_id": consultation.id,
                },
            )


def check_valid_status_for_cancelled(appointment: Appointment):
    if (
        appointment.status == AppointmentStatus.COMPLETED
        or appointment.status == AppointmentStatus.NO_SHOW
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel appointment in status {appointment.status!r}",
        )


def check_valid_status_for_confirmed(appointment: Appointment):
    if (
        appointment.status == AppointmentStatus.CANCELLED
        or appointment.status == AppointmentStatus.NO_SHOW
        or appointment.status == AppointmentStatus.COMPLETED
        or appointment.status == AppointmentStatus.CONFIRMED
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot confirm appointment in status {appointment.status!r}",
        )


def check_valid_status_for_completed(appointment: Appointment):
    if (
        appointment.status == AppointmentStatus.CANCELLED
        or appointment.status == AppointmentStatus.NO_SHOW
        or appointment.status == AppointmentStatus.COMPLETED
        or appointment.status == AppointmentStatus.SCHEDULED
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot confirm appointment in status {appointment.status!r}",
        )
    if appointment.starts_at + timedelta(minutes=10) > datetime.now(
        tz=settings.timezone.europe_moscow
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot complete appointment before start time",
        )


def check_valid_status_for_set_no_show(appointment: Appointment):
    if (
        appointment.status == AppointmentStatus.CANCELLED
        or appointment.status == AppointmentStatus.COMPLETED
        or appointment.status == AppointmentStatus.SCHEDULED
        or appointment.status == AppointmentStatus.NO_SHOW
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot confirm appointment in status {appointment.status!r}",
        )
    if appointment.starts_at + timedelta(minutes=10) > datetime.now(
        tz=settings.timezone.europe_moscow
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot set no-show before start time",
        )


async def _ensure_owns_doctor(appointment: Appointment, current_user: User):
    if appointment.doctor_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not your appointment"
        )


async def _ensure_owns_patient(appointment: Appointment, current_user: User):
    if appointment.patient_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not your appointment"
        )

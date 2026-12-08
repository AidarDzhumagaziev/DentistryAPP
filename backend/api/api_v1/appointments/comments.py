from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from api.api_v1.auth.validation import require_role
from common.enums.enums_db import AppointmentStatus, RoleType
from core.db_helper import db_helper
from core.models import Appointment, AppointmentComment, User

from .validation import _ensure_owns_doctor, _ensure_owns_patient

router = APIRouter()


class AppointmentCommentWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class AppointmentCommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    appointment_id: int
    text: str
    created_at: datetime
    updated_at: datetime


async def get_appointment_for_comment(
    session: AsyncSession, appointment_id: int, *, for_update: bool = False
) -> Appointment:
    appointment = await session.get(
        Appointment, appointment_id, with_for_update=for_update or None
    )
    if appointment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Appointment not found")
    return appointment


async def writable_appointment(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    appointment_id: Annotated[int, Path(gt=0)],
    user: User = Depends(require_role(RoleType.PATIENT)),
) -> Appointment:
    appointment = await get_appointment_for_comment(
        session, appointment_id, for_update=True
    )
    await _ensure_owns_patient(appointment=appointment, current_user=user)
    if (
        appointment.status != AppointmentStatus.COMPLETED
        or appointment.ends_at > datetime.now(timezone.utc)
    ):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You can comment only after a completed appointment has ended",
        )
    return appointment


async def get_comment(session: AsyncSession, appointment_id: int) -> AppointmentComment:
    comment = await session.get(AppointmentComment, appointment_id)
    if comment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Appointment comment not found")
    return comment


@router.get("/{appointment_id}/comment/", response_model=AppointmentCommentRead)
async def read_appointment_comment(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    appointment_id: Annotated[int, Path(gt=0)],
    user: User = Depends(require_role(RoleType.PATIENT, RoleType.DOCTOR)),
):
    appointment = await get_appointment_for_comment(session, appointment_id)
    if user.role.name == RoleType.PATIENT:
        await _ensure_owns_patient(appointment=appointment, current_user=user)
    else:
        await _ensure_owns_doctor(appointment=appointment, current_user=user)
    return await get_comment(session, appointment.id)


@router.post(
    "/{appointment_id}/comment/",
    response_model=AppointmentCommentRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_appointment_comment(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    payload: AppointmentCommentWrite,
    appointment: Appointment = Depends(writable_appointment),
):
    if await session.get(AppointmentComment, appointment.id) is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Appointment already has a comment"
        )
    comment = AppointmentComment(appointment_id=appointment.id, text=payload.text)
    session.add(comment)
    await session.commit()
    return comment


@router.patch("/{appointment_id}/comment/", response_model=AppointmentCommentRead)
async def update_appointment_comment(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    payload: AppointmentCommentWrite,
    appointment: Appointment = Depends(writable_appointment),
):
    comment = await get_comment(session, appointment.id)
    comment.text = payload.text
    await session.flush()
    await session.refresh(comment, ["updated_at"])
    await session.commit()
    return comment

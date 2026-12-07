from typing import Annotated

from fastapi import APIRouter, status, Depends

from sqlalchemy.ext.asyncio import AsyncSession

from api.api_v1.auth.validation import require_role
from api.api_v1.doctors.cabinet_access import lock_doctor
from common.enums.enums_db import RoleType

from core.db_helper import db_helper
from core.models import WorkSchedule

from .validation import validate_time_range, validate_schedule_cabinet
from .crud import (
    orm_create_work_schedule,
    orm_delete_work_schedule,
)
from .schemas import (
    WorkScheduleRead,
    WorkScheduleCreate,
)
from .dependecies import (
    get_work_schedule_updating,
    locked_work_schedule,
    work_schedule_by_id,
)

router = APIRouter(tags=["WorkSchedules"])


@router.post(
    "/",
    response_model=WorkScheduleRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def create_work_schedule(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    work_schedule_create: WorkScheduleCreate,
):
    validate_time_range(work_schedule_create.start_time, work_schedule_create.end_time)
    await lock_doctor(session, work_schedule_create.doctor_id)
    await validate_schedule_cabinet(
        session=session,
        doctor_id=work_schedule_create.doctor_id,
        weekday=work_schedule_create.weekday,
        start_time=work_schedule_create.start_time,
        cabinet_id=work_schedule_create.cabinet_id,
        end_time=work_schedule_create.end_time,
    )
    return await orm_create_work_schedule(
        session=session, work_schedule_create=work_schedule_create
    )


@router.get("/{work_schedule_id}/", response_model=WorkScheduleRead)
async def get_work_schedule(work_schedule: WorkSchedule = Depends(work_schedule_by_id)):
    return work_schedule


@router.put(
    "/{work_schedule_id}/",
    response_model=WorkScheduleRead,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def update_work_schedule(
    schedule: WorkSchedule = Depends(get_work_schedule_updating),
):
    return schedule


@router.patch(
    "/{work_schedule_id}/",
    response_model=WorkScheduleRead,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def update_partial_work_schedule(
    schedule: WorkSchedule = Depends(get_work_schedule_updating),
):
    return schedule


@router.delete(
    "/{work_schedule_id}/",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_role(RoleType.ADMIN))],
)
async def delete_work_schedule(
    session: Annotated[AsyncSession, Depends(db_helper.session_getter)],
    schedule: WorkSchedule = Depends(locked_work_schedule),
):
    await orm_delete_work_schedule(session=session, schedule=schedule)

from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PositiveInt,
    StringConstraints,
    field_validator,
)

from api.api_v1.cabinets.schemas import CabinetRead
from api.api_v1.specializations.schemas import SpecializationRead
from api.api_v1.users.schemas import UserAdminCreate, UserBase, UserShortRead


class DoctorBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    experience_years: int = Field(gt=0)
    bio: str
    photo_url: str
    is_active: bool = True


class DoctorCreate(DoctorBase):
    user_id: int
    specializations_ids: list[int] = Field(min_length=1)


class DoctorAdminCreate(DoctorBase):
    user: UserAdminCreate
    specializations_ids: list[int] = Field(min_length=1)


class DoctorSpecializationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    specialization: SpecializationRead


class DoctorRead(DoctorBase):
    experience_years: int = Field(ge=0)
    user_id: int
    user: UserShortRead
    specializations: list[DoctorSpecializationRead]


class DoctorProfileUserRead(UserShortRead):
    email: str | None


class DoctorProfileRead(DoctorRead):
    user: DoctorProfileUserRead
    cabinets: list[CabinetRead]


class DoctorProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
    ] | None = None
    email: EmailStr | None = Field(default=None, max_length=50)
    phone: str | None = Field(default=None, pattern=r"^\+[0-9]{11}$")
    bio: str | None = None
    photo_url: str | None = Field(default=None, max_length=255)
    experience_years: int | None = Field(default=None, ge=0, le=2_147_483_647)

    @field_validator("*", mode="before")
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Field cannot be null")
        return value

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return UserBase.normalize_email(value)


class DoctorUpdate(DoctorBase):
    specializations_ids: list[int] = Field(min_length=1)


class DoctorUpdatePartial(DoctorUpdate):
    experience_years: int | None = Field(default=None, gt=0)  # type: ignore[assignment]
    bio: str | None = None  # type: ignore[assignment]
    photo_url: str | None = None  # type: ignore[assignment]
    is_active: bool | None = None  # type: ignore[assignment]
    specializations_ids: list[int] | None = Field(default=None, min_length=1)  # type: ignore[assignment]


class DoctorShortRead(BaseModel):
    user_id: int
    user: UserShortRead


class DoctorCabinets(BaseModel):
    cabinet_ids: list[PositiveInt]

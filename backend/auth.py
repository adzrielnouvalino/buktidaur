"""Autentikasi: register, login, me + dependency JWT & RBAC."""
from datetime import datetime, timedelta, timezone
from enum import Enum

import jwt
import pymysql
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field, field_validator

from config import ALLOW_REGULATOR_SELF_REGISTER, JWT_ALGORITHM, JWT_EXPIRE_MINUTES, JWT_SECRET
from db import get_db
from services import check_password, create_party, get_party, get_party_by_email, public_party

router = APIRouter(prefix="/auth", tags=["Auth"])
bearer_scheme = HTTPBearer(auto_error=False, description="Tempel access_token dari POST /auth/login")


class Role(str, Enum):
    TPS3R = "TPS3R"
    PENGEPUL = "PENGEPUL"
    DAUR_ULANG = "DAUR_ULANG"
    BRAND = "BRAND"
    REGULATOR = "REGULATOR"


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=150, examples=["TPS3R Sukolilo"])
    email: EmailStr = Field(examples=["tps3r.baru@buktidaur.id"])
    password: str = Field(min_length=8, examples=["Min8Karakter!"])
    role: Role
    region: str = Field(min_length=2, max_length=100, examples=["Surabaya"])

    @field_validator("password")
    @classmethod
    def bcrypt_limit(cls, v: str) -> str:
        if len(v.encode("utf-8")) > 72:
            raise ValueError("password maksimal 72 byte (batas bcrypt)")
        return v


class LoginIn(BaseModel):
    email: EmailStr = Field(examples=["tps3r@buktidaur.id"])
    password: str = Field(examples=["Min8Karakter!"])


class PartyOut(BaseModel):
    id: str
    name: str
    role: Role
    region: str
    email: str
    public_key_pem: str
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    party: PartyOut


def create_access_token(party: dict) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": party["id"],
        "party_id": party["id"],
        "name": party["name"],
        "role": party["role"],
        "iat": now,
        "exp": now + timedelta(minutes=JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(claims, JWT_SECRET, algorithm=JWT_ALGORITHM)


def _token_response(party: dict) -> dict:
    return {
        "access_token": create_access_token(party),
        "token_type": "bearer",
        "expires_in": JWT_EXPIRE_MINUTES * 60,
        "party": public_party(party),
    }


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    conn=Depends(get_db),
) -> dict:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token tidak valid atau tidak ada",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    try:
        claims = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token kedaluwarsa", headers={"WWW-Authenticate": "Bearer"})
    except jwt.InvalidTokenError:
        raise unauthorized
    party = get_party(conn, claims.get("party_id") or claims.get("sub"))
    if not party:
        raise unauthorized
    return public_party(party)


def require_roles(*roles: str):
    """Dependency RBAC: `Depends(require_roles("TPS3R", "PENGEPUL"))`."""
    allowed = {r.value if isinstance(r, Role) else r for r in roles}

    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role {user['role']} tidak diizinkan. Dibutuhkan: {', '.join(sorted(allowed))}",
            )
        return user

    return checker


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
             summary="Sign up: buat akun + pasangan kunci ECDSA P-256")
def register(data: RegisterIn, conn=Depends(get_db)):
    if data.role == Role.REGULATOR and not ALLOW_REGULATOR_SELF_REGISTER:
        raise HTTPException(status_code=403, detail="Pendaftaran role REGULATOR hanya dapat dilakukan oleh admin")
    if get_party_by_email(conn, data.email):
        raise HTTPException(status_code=409, detail="Email sudah terdaftar")
    try:
        party = create_party(conn, name=data.name.strip(), role=data.role.value, region=data.region.strip(),
                             email=data.email, password=data.password)
        conn.commit()
    except pymysql.err.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Email sudah terdaftar")
    return _token_response(party)


@router.post("/login", response_model=TokenOut, summary="Login: email + password -> JWT access_token")
def login(data: LoginIn, conn=Depends(get_db)):
    party = get_party_by_email(conn, data.email)
    if not party or not check_password(data.password, party["password_hash"]):
        raise HTTPException(status_code=401, detail="Email atau password salah")
    return _token_response(party)


@router.get("/me", response_model=PartyOut, summary="Profil user dari header Authorization: Bearer <token>")
def me(user: dict = Depends(get_current_user)):
    return user

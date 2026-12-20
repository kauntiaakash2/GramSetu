import json
import logging
import time
from collections import deque
from contextlib import asynccontextmanager
from threading import Lock
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteError

from .config import Settings
from .db import engine_for, farmers, memberships, organizations
from .procurement import order_router
from .security import Identity


class Login(BaseModel):
    account: str = Field(min_length=1, max_length=80)
    password: SecretStr = Field(max_length=256)


class Membership(BaseModel):
    org_id: UUID
    role: str


class Profile(BaseModel):
    user_id: UUID
    locale: str
    memberships: list[Membership]


class Farmer(BaseModel):
    id: UUID
    display_name: str


def create_app(settings: Settings | None = None):
    settings = settings or Settings()
    engine = engine_for(settings)
    identity = Identity(settings)

    @asynccontextmanager
    async def lifespan(app):
        yield
        engine.dispose()

    app = FastAPI(title="GramSetu", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.cors_origin],
        allow_methods=["GET", "POST", "PUT"],
        allow_credentials=identity.demo,
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Organization-ID",
        ],
    )
    router = APIRouter(prefix="/api/v1")

    def error(request, status):
        codes = {
            401: "unauthenticated",
            403: "forbidden",
            404: "not_found",
            409: "conflict",
            422: "invalid_input",
            429: "rate_limited",
            503: "unavailable",
        }
        code = codes.get(status, "request_failed")
        return JSONResponse(
            {
                "code": code,
                "message": code.replace("_", " "),
                "details": {},
                "request_id": request.state.rid,
            },
            status_code=status,
        )

    @app.middleware("http")
    async def log_request(request: Request, call_next):
        request.state.rid = str(uuid4())
        start = time.monotonic()
        try:
            response = await call_next(request)
        except Exception:  # noqa: BLE001 - return a redacted boundary error
            response = error(request, 500)
        response.headers["X-Request-ID"] = request.state.rid
        response.headers["Cache-Control"] = "no-store"
        logging.getLogger("uvicorn.error").info(
            json.dumps(
                {
                    "request_id": request.state.rid,
                    "status": response.status_code,
                    "duration_ms": int((time.monotonic() - start) * 1000),
                }
            )
        )
        return response

    @app.exception_handler(StarletteError)
    async def http_error(request, exc):
        return error(request, exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return error(request, 422)

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request, exc):
        return error(request, 503)

    def actor(
        creds: Annotated[
            HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
        ],
    ) -> UUID:
        if not creds:
            raise HTTPException(401)
        return identity.verify(creds.credentials)

    @router.get("/health/live")
    def live():
        return {"status": "live"}

    @router.get("/health/ready")
    def ready():
        with engine.connect() as db:
            if db.scalar(text("select version_num from alembic_version")) != "0004":
                raise HTTPException(503)
        return {"status": "ready"}

    if identity.demo:
        attempts: deque[float] = deque()
        throttle = Lock()

        @router.post("/auth/demo")
        def login(body: Login, request: Request, response: Response):
            if (
                request.headers.get("origin", settings.cors_origin)
                != settings.cors_origin
            ):
                raise HTTPException(403)
            with throttle:
                now = time.monotonic()
                while attempts and attempts[0] <= now - 60:
                    attempts.popleft()
                if len(attempts) >= 60:
                    raise HTTPException(429)
                attempts.append(now)
            token = identity.login(body.account, body.password.get_secret_value())
            response.set_cookie(
                "gramsetu_local",
                token,
                httponly=True,
                samesite="strict",
                path="/api/v1/auth/demo",
                max_age=1800,
            )
            return {"access_token": token, "token_type": "bearer"}

        @router.post("/auth/demo/session")
        def restore(request: Request):
            if request.headers.get("origin") != settings.cors_origin:
                raise HTTPException(403)
            token = request.cookies.get("gramsetu_local")
            if not token:
                raise HTTPException(401)
            identity.verify(token)
            return {"access_token": token}

        @router.post("/auth/demo/logout")
        def logout(request: Request, response: Response):
            if request.headers.get("origin") != settings.cors_origin:
                raise HTTPException(403)
            response.delete_cookie(
                "gramsetu_local",
                path="/api/v1/auth/demo",
                httponly=True,
                samesite="strict",
            )
            return {"signed_out": True}

    @router.get("/me", response_model=Profile)
    def me(user: Annotated[UUID, Depends(actor)]):
        with engine.connect() as db:
            rows = (
                db.execute(
                    select(memberships.c.org_id, memberships.c.role).where(
                        memberships.c.user_id == user
                    )
                )
                .mappings()
                .all()
            )
            if not rows:
                raise HTTPException(403)
            return {"user_id": user, "locale": "en", "memberships": rows}

    @router.get("/organizations/{org_id}/farmers", response_model=list[Farmer])
    def registry(
        org_id: UUID,
        user: Annotated[UUID, Depends(actor)],
        offset: int = Query(0, ge=0),
        limit: int = Query(50, ge=1, le=100),
    ):
        with engine.begin() as db:
            member = db.execute(
                select(memberships.c.role, organizations.c.type)
                .join(organizations)
                .where(memberships.c.user_id == user, memberships.c.org_id == org_id)
                .with_for_update(read=True)
            ).first()
            if member is None:
                raise HTTPException(404)
            if member.role != "coordinator" or member.type != "FPO":
                raise HTTPException(403)
            return (
                db.execute(
                    select(farmers.c.id, farmers.c.display_name)
                    .where(farmers.c.fpo_id == org_id)
                    .order_by(farmers.c.id)
                    .offset(offset)
                    .limit(limit)
                )
                .mappings()
                .all()
            )

    router.include_router(order_router(engine, actor))
    app.include_router(router)
    return app

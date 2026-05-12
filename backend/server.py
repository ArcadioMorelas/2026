from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class Contact(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    is_default: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ContactCreate(BaseModel):
    name: str
    phone: str
    is_default: bool = False


class ContactUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    is_default: Optional[bool] = None


class Template(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    label: str
    command: str
    description: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TemplateCreate(BaseModel):
    label: str
    command: str
    description: str = ""


class SmsLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    phone: str
    contact_name: str = ""
    message: str
    status: str  # sent | failed | cancelled | unknown
    confirmation: Optional[str] = None
    sent_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SmsLogCreate(BaseModel):
    phone: str
    contact_name: str = ""
    message: str
    status: str
    confirmation: Optional[str] = None


# ---------- Helpers ----------
def clean(doc: dict) -> dict:
    doc.pop("_id", None)
    return doc


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "AAPS SMS Tool API"}


# Contacts
@api_router.post("/contacts", response_model=Contact)
async def create_contact(payload: ContactCreate):
    contact = Contact(**payload.dict())
    if contact.is_default:
        await db.contacts.update_many({}, {"$set": {"is_default": False}})
    await db.contacts.insert_one(contact.dict())
    return contact


@api_router.get("/contacts", response_model=List[Contact])
async def list_contacts():
    docs = await db.contacts.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [Contact(**d) for d in docs]


@api_router.put("/contacts/{contact_id}", response_model=Contact)
async def update_contact(contact_id: str, payload: ContactUpdate):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if not update:
        raise HTTPException(400, "Brak pól do aktualizacji")
    if update.get("is_default"):
        await db.contacts.update_many({}, {"$set": {"is_default": False}})
    result = await db.contacts.find_one_and_update(
        {"id": contact_id}, {"$set": update}, return_document=True
    )
    if not result:
        raise HTTPException(404, "Kontakt nie znaleziony")
    return Contact(**clean(result))


@api_router.delete("/contacts/{contact_id}")
async def delete_contact(contact_id: str):
    res = await db.contacts.delete_one({"id": contact_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Kontakt nie znaleziony")
    return {"ok": True}


# Templates
@api_router.post("/templates", response_model=Template)
async def create_template(payload: TemplateCreate):
    tpl = Template(**payload.dict())
    await db.templates.insert_one(tpl.dict())
    return tpl


@api_router.get("/templates", response_model=List[Template])
async def list_templates():
    docs = await db.templates.find({}, {"_id": 0}).sort("created_at", 1).to_list(500)
    if not docs:
        # Seed AAPS SMS Communicator-like default commands
        defaults = [
            {"label": "BOLUS 1.0", "command": "BOLUS 1.0", "description": "Podaj bolus 1.0 U"},
            {"label": "BOLUS 2.0", "command": "BOLUS 2.0", "description": "Podaj bolus 2.0 U"},
            {"label": "CARBS 30", "command": "CARBS 30", "description": "Wpisz 30 g węgli"},
            {"label": "CARBS 60", "command": "CARBS 60", "description": "Wpisz 60 g węgli"},
            {"label": "PUMP STATUS", "command": "PUMP", "description": "Status pompy"},
            {"label": "LOOP STATUS", "command": "LOOP STATUS", "description": "Status pętli"},
            {"label": "LOOP SUSPEND 30", "command": "LOOP SUSPEND 30", "description": "Zawieś pętlę na 30 min"},
            {"label": "LOOP RESUME", "command": "LOOP RESUME", "description": "Wznów pętlę"},
            {"label": "TARGETS", "command": "TARGETS", "description": "Pokaż cele glikemii"},
            {"label": "BG", "command": "BG", "description": "Aktualna glikemia"},
        ]
        for d in defaults:
            tpl = Template(**d)
            await db.templates.insert_one(tpl.dict())
        docs = await db.templates.find({}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return [Template(**d) for d in docs]


@api_router.delete("/templates/{template_id}")
async def delete_template(template_id: str):
    res = await db.templates.delete_one({"id": template_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Szablon nie znaleziony")
    return {"ok": True}


# SMS log
@api_router.post("/sms-log", response_model=SmsLog)
async def create_sms_log(payload: SmsLogCreate):
    log = SmsLog(**payload.dict())
    await db.sms_logs.insert_one(log.dict())
    return log


@api_router.get("/sms-log", response_model=List[SmsLog])
async def list_sms_logs(limit: int = 100):
    docs = await db.sms_logs.find({}, {"_id": 0}).sort("sent_at", -1).to_list(limit)
    return [SmsLog(**d) for d in docs]


@api_router.delete("/sms-log")
async def clear_sms_logs():
    await db.sms_logs.delete_many({})
    return {"ok": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

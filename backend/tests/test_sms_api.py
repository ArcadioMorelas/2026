"""Backend API tests for AAPS SMS Tool."""
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://aaps-android.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- Root ----------
class TestRoot:
    def test_root_ok(self, client):
        r = client.get(f"{API}/")
        assert r.status_code == 200
        body = r.json()
        assert "message" in body
        assert "AAPS" in body["message"]


# ---------- Contacts ----------
class TestContacts:
    created_ids = []

    def test_clear_existing_then_create(self, client):
        # clean up any TEST_ contacts from previous runs
        existing = client.get(f"{API}/contacts").json()
        for c in existing:
            if c.get("name", "").startswith("TEST_"):
                client.delete(f"{API}/contacts/{c['id']}")

        r = client.post(f"{API}/contacts", json={"name": "TEST_Alice", "phone": "+48111222333", "is_default": False})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == "TEST_Alice"
        assert body["phone"] == "+48111222333"
        assert body["is_default"] is False
        assert "id" in body and body["id"]
        assert "_id" not in body
        TestContacts.created_ids.append(body["id"])

    def test_create_default_unique(self, client):
        # create first default
        r1 = client.post(f"{API}/contacts", json={"name": "TEST_Bob", "phone": "+48222333444", "is_default": True})
        assert r1.status_code == 200
        bob_id = r1.json()["id"]
        TestContacts.created_ids.append(bob_id)
        assert r1.json()["is_default"] is True

        # create second default - first should now not be default
        r2 = client.post(f"{API}/contacts", json={"name": "TEST_Carol", "phone": "+48333444555", "is_default": True})
        assert r2.status_code == 200
        carol_id = r2.json()["id"]
        TestContacts.created_ids.append(carol_id)
        assert r2.json()["is_default"] is True

        # GET list and ensure only one default
        listing = client.get(f"{API}/contacts").json()
        assert "_id" not in (listing[0] if listing else {})
        defaults = [c for c in listing if c.get("is_default")]
        assert len(defaults) == 1, f"Expected exactly 1 default, got {len(defaults)}"
        assert defaults[0]["id"] == carol_id

    def test_list_contains_created(self, client):
        listing = client.get(f"{API}/contacts").json()
        ids = [c["id"] for c in listing]
        for cid in TestContacts.created_ids:
            assert cid in ids
        for c in listing:
            assert "_id" not in c

    def test_update_contact(self, client):
        cid = TestContacts.created_ids[0]  # Alice (not default)
        r = client.put(f"{API}/contacts/{cid}", json={"name": "TEST_Alice2", "is_default": True})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == "TEST_Alice2"
        assert body["is_default"] is True
        assert "_id" not in body

        # Verify uniqueness of default after update
        listing = client.get(f"{API}/contacts").json()
        defaults = [c for c in listing if c.get("is_default")]
        assert len(defaults) == 1
        assert defaults[0]["id"] == cid

    def test_update_no_fields(self, client):
        cid = TestContacts.created_ids[0]
        r = client.put(f"{API}/contacts/{cid}", json={})
        assert r.status_code == 400

    def test_update_not_found(self, client):
        r = client.put(f"{API}/contacts/nonexistent-id", json={"name": "X"})
        assert r.status_code == 404

    def test_delete_contact(self, client):
        # Delete all created
        for cid in TestContacts.created_ids:
            r = client.delete(f"{API}/contacts/{cid}")
            assert r.status_code == 200
            assert r.json().get("ok") is True
        # Verify gone
        listing = client.get(f"{API}/contacts").json()
        remaining_ids = [c["id"] for c in listing]
        for cid in TestContacts.created_ids:
            assert cid not in remaining_ids

    def test_delete_not_found(self, client):
        r = client.delete(f"{API}/contacts/nonexistent-id")
        assert r.status_code == 404


# ---------- Templates ----------
class TestTemplates:
    custom_id = None

    def test_auto_seed_defaults(self, client):
        r = client.get(f"{API}/templates")
        assert r.status_code == 200
        docs = r.json()
        assert len(docs) >= 10
        commands = {d["command"] for d in docs}
        for expected in ["BOLUS 1.0", "CARBS 30", "LOOP SUSPEND 30", "LOOP RESUME", "PUMP", "BG", "TARGETS"]:
            assert expected in commands, f"Missing seeded command: {expected}"
        for d in docs:
            assert "_id" not in d
            assert "id" in d and d["id"]

    def test_seed_idempotent(self, client):
        first = client.get(f"{API}/templates").json()
        second = client.get(f"{API}/templates").json()
        assert len(first) == len(second), "Seed should not duplicate on subsequent calls"

    def test_create_custom_template(self, client):
        r = client.post(f"{API}/templates", json={
            "label": "TEST_CUSTOM", "command": "CARBS 99", "description": "test"
        })
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["label"] == "TEST_CUSTOM"
        assert body["command"] == "CARBS 99"
        assert "_id" not in body
        TestTemplates.custom_id = body["id"]

        # Verify in list
        listing = client.get(f"{API}/templates").json()
        ids = [t["id"] for t in listing]
        assert TestTemplates.custom_id in ids

    def test_delete_custom_template(self, client):
        assert TestTemplates.custom_id
        r = client.delete(f"{API}/templates/{TestTemplates.custom_id}")
        assert r.status_code == 200
        # verify gone
        listing = client.get(f"{API}/templates").json()
        assert TestTemplates.custom_id not in [t["id"] for t in listing]

    def test_delete_template_not_found(self, client):
        r = client.delete(f"{API}/templates/nonexistent-id")
        assert r.status_code == 404


# ---------- SMS Log ----------
class TestSmsLog:
    def test_clear_then_create_sorted(self, client):
        # Clear all
        r = client.delete(f"{API}/sms-log")
        assert r.status_code == 200
        assert client.get(f"{API}/sms-log").json() == []

        # Create three logs
        ids = []
        for i, msg in enumerate(["BOLUS 1.0", "CARBS 30", "LOOP STATUS"]):
            r = client.post(f"{API}/sms-log", json={
                "phone": "+48111222333",
                "contact_name": f"TEST_{i}",
                "message": msg,
                "status": "sent",
                "confirmation": None,
            })
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["message"] == msg
            assert body["status"] == "sent"
            assert "sent_at" in body
            assert "_id" not in body
            ids.append(body["id"])

        # List and check sort desc (newest first)
        listing = client.get(f"{API}/sms-log").json()
        assert len(listing) == 3
        # newest first => last created (LOOP STATUS) should be first
        assert listing[0]["message"] == "LOOP STATUS"
        assert listing[2]["message"] == "BOLUS 1.0"
        for d in listing:
            assert "_id" not in d

    def test_log_with_confirmation(self, client):
        r = client.post(f"{API}/sms-log", json={
            "phone": "+48999888777",
            "contact_name": "TEST_Pump",
            "message": "BOLUS 2.0",
            "status": "sent",
            "confirmation": "Bolus 2.0 U delivered",
        })
        assert r.status_code == 200
        body = r.json()
        assert body["confirmation"] == "Bolus 2.0 U delivered"

    def test_clear_logs(self, client):
        r = client.delete(f"{API}/sms-log")
        assert r.status_code == 200
        assert client.get(f"{API}/sms-log").json() == []


# ---------- Cleanup (templates leave seed defaults intact) ----------
def test_cleanup_test_data():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    # Delete any leftover TEST_ contacts
    for c in s.get(f"{API}/contacts").json():
        if c.get("name", "").startswith("TEST_"):
            s.delete(f"{API}/contacts/{c['id']}")
    # Delete any leftover TEST_ templates
    for t in s.get(f"{API}/templates").json():
        if t.get("label", "").startswith("TEST_"):
            s.delete(f"{API}/templates/{t['id']}")
    # Clear sms logs
    s.delete(f"{API}/sms-log")

from fastapi.testclient import TestClient
from tests.test_auth import client

def test_invalid_coordinates():
    r=client.put("/api/v1/locations/property/none",json={"latitude":91,"longitude":0})
    assert r.status_code in {401,422}

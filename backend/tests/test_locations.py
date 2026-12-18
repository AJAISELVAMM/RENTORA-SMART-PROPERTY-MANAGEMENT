from tests.test_auth import client


def test_location_geocode_and_reverse_proxy(monkeypatch):
    calls = []

    async def fake_request(endpoint, params):
        calls.append((endpoint, params))
        if endpoint == "search":
            return [{"place_id": 1, "display_name": "Chennai, Tamil Nadu, India", "address": {"postcode": "600001"}}]
        return {"address": {"postcode": "600001"}}

    monkeypatch.setattr("app.api.v1.locations._request_nominatim", fake_request)

    search = client.get("/api/v1/locations/geocode", params={"q": " Chennai "})
    reverse = client.get(
        "/api/v1/locations/reverse-geocode",
        params={"lat": 13.08, "lon": 80.27},
    )
    too_short = client.get("/api/v1/locations/geocode", params={"q": "Ch"})

    assert search.status_code == 200
    assert search.json()["data"][0]["address"]["postcode"] == "600001"
    assert reverse.status_code == 200
    assert reverse.json()["data"]["address"]["postcode"] == "600001"
    assert too_short.status_code == 422
    assert calls == [
        ("search", {"q": "Chennai", "format": "jsonv2", "addressdetails": "1", "limit": "5", "countrycodes": "in"}),
        ("reverse", {"lat": "13.08", "lon": "80.27", "format": "jsonv2", "addressdetails": "1"}),
    ]

import httpx
from app.config import get_settings

async def search(address:str):
    async with httpx.AsyncClient(timeout=10) as client:
        return (await client.get("https://nominatim.openstreetmap.org/search",
            params={"q":address,"format":"json","limit":5},
            headers={"User-Agent":get_settings().geocoding_user_agent})).json()

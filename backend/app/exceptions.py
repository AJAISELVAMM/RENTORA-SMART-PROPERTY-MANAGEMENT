from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def api_error(message: str, status_code: int = 400, data=None):
    return JSONResponse(status_code=status_code, content={"success": False, "message": message, "data": data, "meta": None})


async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = [{key: value for key, value in error.items() if key != "ctx"} for error in exc.errors()]
    return JSONResponse(status_code=422, content=jsonable_encoder({
        "success": False,
        "message": "Validation error",
        "data": errors,
        "meta": None,
    }))

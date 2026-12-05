"""Built-in HTTP API tester endpoint."""

from fastapi import APIRouter, Depends

from pyforge.api.deps import verify_token
from pyforge.schemas import HttpTestRequest, HttpTestResponse
from pyforge.services.http_client_service import send_http_request

router = APIRouter(prefix="/api/http", tags=["http"], dependencies=[Depends(verify_token)])


@router.post("/request", response_model=HttpTestResponse)
async def execute_http_test(body: HttpTestRequest) -> HttpTestResponse:
    return await send_http_request(body)

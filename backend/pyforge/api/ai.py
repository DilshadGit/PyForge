"""Optional AI error/traceback explanation endpoint."""

from fastapi import APIRouter, Depends

from pyforge.api.deps import verify_token
from pyforge.schemas import AiExplainRequest, AiExplainResponse
from pyforge.services.ai_service import explain_error

router = APIRouter(prefix="/api/ai", tags=["ai"], dependencies=[Depends(verify_token)])


@router.post("/explain", response_model=AiExplainResponse)
async def ai_explain_error(body: AiExplainRequest) -> AiExplainResponse:
    return await explain_error(body)

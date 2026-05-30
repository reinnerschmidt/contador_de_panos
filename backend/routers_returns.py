from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime
from pydantic import BaseModel

from . import models, schemas
from .database import get_db
# from .mock_serial import serial_scanner # For development without arduino
from .serial_service import serial_scanner # Real Hardware

router = APIRouter()

class StartReturnRequest(BaseModel):
    entrega_id: int

@router.post("/start")
def start_return(req: StartReturnRequest, db: Session = Depends(get_db)):
    entrega = db.query(models.Entrega).filter(models.Entrega.id == req.entrega_id).first()
    if not entrega:
        raise HTTPException(status_code=404, detail="Entrega não encontrada")
    if entrega.status == "finalizada":
        raise HTTPException(status_code=400, detail="Entrega já devolvida")
    
    # Inicia a leitura do hardware
    serial_scanner.start_reading()
    
    return {"message": "Contagem iniciada", "status": "running"}

@router.get("/status")
def get_return_status():
    if not serial_scanner.is_running:
        return {"status": "stopped", "count": serial_scanner.get_count()}
    return {"status": "running", "count": serial_scanner.get_count()}

@router.post("/stop")
def stop_return(req: StartReturnRequest, db: Session = Depends(get_db)):
    # Stop hardware reading
    final_count = serial_scanner.stop_reading()
    
    entrega = db.query(models.Entrega).filter(models.Entrega.id == req.entrega_id).first()
    if not entrega:
        raise HTTPException(status_code=404, detail="Entrega não encontrada para salvar o log")
    
    # Calculate differences
    expected = entrega.quantidade_entregue
    difference = final_count - expected
    
    # Save log - AGORA SALVA SEMPRE, DIVERGENTE OU NÃO, CONFORME SOLICITADO
    nova_devolucao = models.Devolucao(
        user_id=entrega.user_id,
        entrega_id=entrega.id,
        quantidade_recebida=expected,
        quantidade_devolvida=final_count,
        diferenca=difference,
        data_hora=datetime.utcnow()
    )
    db.add(nova_devolucao)
    
    # Update Delivery Status
    entrega.status = "finalizada"
    db.commit()
    
    return {
        "message": "Devolução finalizada",
        "esperado": expected,
        "contado": final_count,
        "diferenca": difference,
        "divergente": difference != 0
    }

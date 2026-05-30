from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from typing import List
from contextlib import asynccontextmanager

from . import models, schemas
from .database import engine, get_db
from .scheduler_service import start_scheduler

models.Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    start_scheduler()
    yield
    # Shutdown
    pass

app = FastAPI(title="Gestão de Panos API", lifespan=lifespan)

app.mount("/frontend", StaticFiles(directory="frontend"), name="frontend")

@app.get("/")
def root():
    return RedirectResponse(url="/frontend/index.html")

# --- AUTH ---
@app.post("/api/login", response_model=schemas.Usuario)
def login(login_req: schemas.LoginRequest, db: Session = Depends(get_db)):
    if login_req.role not in ["admin", "user", "gestao"]:
        raise HTTPException(status_code=400, detail="Role inválida.")

    db_user = db.query(models.Usuario).filter(
        models.Usuario.cpf == login_req.cpf, 
        models.Usuario.role == login_req.role
    ).first()
    
    if not db_user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado ou role inválida.")
    
    return db_user

# --- ADMIN: USERS ---
@app.post("/api/users", response_model=schemas.Usuario)
def create_user(user: schemas.UsuarioCreate, db: Session = Depends(get_db)):
    db_user = db.query(models.Usuario).filter(models.Usuario.cpf == user.cpf).first()
    if db_user:
        raise HTTPException(status_code=400, detail="CPF já cadastrado")
    
    new_user = models.Usuario(**user.model_dump())
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@app.get("/api/users", response_model=List[schemas.Usuario])
def get_users(skip: int = 0, limit: int = 10000, db: Session = Depends(get_db)):
    return db.query(models.Usuario).offset(skip).limit(limit).all()

@app.put("/api/users/{user_id}", response_model=schemas.Usuario)
def update_user(user_id: int, user_update: schemas.UsuarioCreate, db: Session = Depends(get_db)):
    db_user = db.query(models.Usuario).filter(models.Usuario.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    
    # Check if CPF is being changed to another existing CPF
    if db_user.cpf != user_update.cpf:
        cpf_exists = db.query(models.Usuario).filter(models.Usuario.cpf == user_update.cpf).first()
        if cpf_exists:
            raise HTTPException(status_code=400, detail="CPF já cadastrado para outro usuário")

    for key, value in user_update.model_dump().items():
        setattr(db_user, key, value)

    db.commit()
    db.refresh(db_user)
    return db_user

@app.delete("/api/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.Usuario).filter(models.Usuario.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    db.delete(user)
    db.commit()
    return {"message": "Usuário removido com sucesso"}

# --- ADMIN: ENTREGAS ---
@app.post("/api/deliveries", response_model=schemas.Entrega)
def create_delivery(entrega: schemas.EntregaCreate, db: Session = Depends(get_db)):
    # Validate user exists
    user = db.query(models.Usuario).filter(models.Usuario.id == entrega.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    
    new_entrega = models.Entrega(**entrega.model_dump())
    db.add(new_entrega)
    db.commit()
    db.refresh(new_entrega)
    return new_entrega
from .routers_returns import router as returns_router
from .routers_dashboard import router as dashboard_router

app.include_router(returns_router, prefix="/api/returns", tags=["returns"])
app.include_router(dashboard_router, prefix="/api/dashboard", tags=["dashboard"])

@app.get("/api/deliveries/pending", response_model=List[schemas.Entrega])
def get_pending_deliveries(db: Session = Depends(get_db)):
    return db.query(models.Entrega).filter(models.Entrega.status == "pendente").all()

@app.get("/api/deliveries/user/{user_id}", response_model=List[schemas.Entrega])
def get_user_deliveries(user_id: int, db: Session = Depends(get_db)):
    return db.query(models.Entrega).filter(
        models.Entrega.user_id == user_id,
        models.Entrega.status == "pendente"
    ).all()

# --- ADMIN: REPORTS ---
@app.get("/api/reports/divergences", response_model=List[schemas.Devolucao])
def get_divergences(db: Session = Depends(get_db)):
    return db.query(models.Devolucao).all()

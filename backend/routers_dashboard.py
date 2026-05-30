from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, extract
from typing import List, Optional
import datetime
import pytz

from . import models, schemas
from .database import get_db

router = APIRouter()

# Timezone configurations
SP_TZ = pytz.timezone('America/Sao_Paulo')

def get_shift_range(date_obj: datetime.date, shift: str):
    """
    Returns the start and end datetime (UTC aware) for a given shift on a specific date.
    T1: 05:30 - 15:00
    T2: 15:20 - 01:00 (next day)
    """
    if shift == 'T1':
        start = SP_TZ.localize(datetime.datetime.combine(date_obj, datetime.time(5, 30)))
        end = SP_TZ.localize(datetime.datetime.combine(date_obj, datetime.time(15, 0)))
    elif shift == 'T2':
        start = SP_TZ.localize(datetime.datetime.combine(date_obj, datetime.time(15, 20)))
        end = SP_TZ.localize(datetime.datetime.combine(date_obj + datetime.timedelta(days=1), datetime.time(1, 0)))
    else:
        # Diario = 00:00 to 23:59:59
        start = SP_TZ.localize(datetime.datetime.combine(date_obj, datetime.time.min))
        end = SP_TZ.localize(datetime.datetime.combine(date_obj, datetime.time.max))
        
    return start.astimezone(pytz.utc).replace(tzinfo=None), end.astimezone(pytz.utc).replace(tzinfo=None)

@router.get("/dashboard", response_model=schemas.DashboardMetrics)
def get_dashboard_metrics(
    start_date_str: Optional[str] = None, 
    end_date_str: Optional[str] = None,
    shift: Optional[str] = None, # 'diario', 'T1', 'T2', 'semanal', 'mensal'
    db: Session = Depends(get_db)
):
    query = db.query(models.Devolucao)
    
    now = datetime.datetime.now(SP_TZ).date()
    # Handle Start Date
    if start_date_str:
        try:
            start_date = datetime.datetime.strptime(start_date_str, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de start_date inválido.")
    else:
        start_date = now

    # Handle End Date
    if end_date_str:
        try:
            end_date = datetime.datetime.strptime(end_date_str, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de end_date inválido.")
    else:
        end_date = start_date

    # Override for Semanal / Mensal if requested without specific dates
    if shift == 'semanal':
        start_date = end_date - datetime.timedelta(days=7)
    elif shift == 'mensal':
        start_date = end_date - datetime.timedelta(days=30)

    start_dt, _ = get_shift_range(start_date, shift if shift in ['T1', 'T2'] else 'Diario')
    _, end_dt = get_shift_range(end_date, shift if shift in ['T1', 'T2'] else 'Diario')

    query = query.filter(models.Devolucao.data_hora >= start_dt, models.Devolucao.data_hora <= end_dt)
            
    returns = query.all()
    
    # Pre-fetch users for mapping to avoid N+1 queries
    users_cache = {
        u.id: {
            "posicao": u.posicao if u.posicao else "Desconhecida", 
            "tecnologia": u.tecnologia if u.tecnologia else "interior"
        } 
        for u in db.query(models.Usuario).all()
    }

    # We need inner join with Entrega to know the cloth type
    metric_data = {
        'recebidos_total': 0, 'devolvidos_total': 0, 'divergencias_total': 0,
        'recebidos_sontara': 0, 'recebidos_socosat': 0,
        'devolvidos_sontara': 0, 'devolvidos_socosat': 0,
        'divergencias_sontara': 0, 'divergencias_socosat': 0,
        'daily_breakdown': {},
        'position_breakdown': {},
        'technology_breakdown': {},
        'shift_breakdown': {}
    }
    
    for r in returns:
        # Check specific shift hours if needed across multiple days
        if shift in ['T1', 'T2']:
            local_dt = pytz.utc.localize(r.data_hora).astimezone(SP_TZ)
            test_date = local_dt.date()
            if shift == 'T2' and local_dt.hour < 5:
                test_date = test_date - datetime.timedelta(days=1)
            
            shift_start_utc, shift_end_utc = get_shift_range(test_date, shift)
            if not (shift_start_utc <= r.data_hora <= shift_end_utc):
                continue

        entrega = db.query(models.Entrega).filter(models.Entrega.id == r.entrega_id).first()
        if not entrega: continue
        
        tipo = entrega.tipo_pano.lower()
        user_info = users_cache.get(r.user_id, {"posicao": "Desconhecida", "tecnologia": "interior"})
        posicao = user_info["posicao"]
        tecnologia = user_info["tecnologia"]
        
        local_dt_utc = pytz.utc.localize(r.data_hora).astimezone(SP_TZ)
        r_shift = "T1"
        if 15 <= local_dt_utc.hour < 24 or local_dt_utc.hour < 5:
            r_shift = "T2"

        # Init daily breakdown dict if not exists
        date_str = r.data_hora.strftime("%Y-%m-%d")
        if date_str not in metric_data['daily_breakdown']:
            metric_data['daily_breakdown'][date_str] = {
                'recebidos_sontara': 0, 'recebidos_socosat': 0,
                'devolvidos_sontara': 0, 'devolvidos_socosat': 0
            }

        def init_breakdown(breakdown_dict, key):
            if key not in breakdown_dict:
                breakdown_dict[key] = {
                    'recebidos_sontara': 0, 'recebidos_socosat': 0,
                    'devolvidos_sontara': 0, 'devolvidos_socosat': 0,
                    'divergencias_sontara': 0, 'divergencias_socosat': 0,
                    'recebidos_total': 0, 'devolvidos_total': 0, 'divergencias_total': 0
                }

        init_breakdown(metric_data['position_breakdown'], posicao)
        init_breakdown(metric_data['technology_breakdown'], tecnologia)
        init_breakdown(metric_data['shift_breakdown'], r_shift)

        def add_to_breakdown(breakdown_dict, key, c_tipo, recebida, devolvida, diferenca):
            b = breakdown_dict[key]
            b['recebidos_total'] += recebida
            b['devolvidos_total'] += devolvida
            b['divergencias_total'] -= diferenca
            
            if c_tipo == 'sontara':
                b['recebidos_sontara'] += recebida
                b['devolvidos_sontara'] += devolvida
                b['divergencias_sontara'] -= diferenca
            elif c_tipo == 'socosat':
                b['recebidos_socosat'] += recebida
                b['devolvidos_socosat'] += devolvida
                b['divergencias_socosat'] -= diferenca

        add_to_breakdown(metric_data['position_breakdown'], posicao, tipo, r.quantidade_recebida, r.quantidade_devolvida, r.diferenca)
        add_to_breakdown(metric_data['technology_breakdown'], tecnologia, tipo, r.quantidade_recebida, r.quantidade_devolvida, r.diferenca)
        add_to_breakdown(metric_data['shift_breakdown'], r_shift, tipo, r.quantidade_recebida, r.quantidade_devolvida, r.diferenca)
            
        metric_data['recebidos_total'] += r.quantidade_recebida
        metric_data['devolvidos_total'] += r.quantidade_devolvida
        if r.diferenca != 0:
            metric_data['divergencias_total'] -= r.diferenca
            
        if tipo == 'sontara':
            metric_data['recebidos_sontara'] += r.quantidade_recebida
            metric_data['devolvidos_sontara'] += r.quantidade_devolvida
            metric_data['daily_breakdown'][date_str]['recebidos_sontara'] += r.quantidade_recebida
            metric_data['daily_breakdown'][date_str]['devolvidos_sontara'] += r.quantidade_devolvida
            if r.diferenca != 0:
                metric_data['divergencias_sontara'] -= r.diferenca
        elif tipo == 'socosat':
            metric_data['recebidos_socosat'] += r.quantidade_recebida
            metric_data['devolvidos_socosat'] += r.quantidade_devolvida
            metric_data['daily_breakdown'][date_str]['recebidos_socosat'] += r.quantidade_recebida
            metric_data['daily_breakdown'][date_str]['devolvidos_socosat'] += r.quantidade_devolvida
            if r.diferenca != 0:
                metric_data['divergencias_socosat'] -= r.diferenca
                
    return schemas.DashboardMetrics(**metric_data)

@router.get("/top-users", response_model=List[schemas.TopUser])
def get_top_users(
    start_date_str: Optional[str] = None, 
    end_date_str: Optional[str] = None,
    shift: Optional[str] = None,
    db: Session = Depends(get_db)
):
    now = datetime.datetime.now(SP_TZ).date()
    if start_date_str:
        start_date = datetime.datetime.strptime(start_date_str, "%Y-%m-%d").date()
    else:
        start_date = now

    if end_date_str:
        end_date = datetime.datetime.strptime(end_date_str, "%Y-%m-%d").date()
    else:
        end_date = start_date

    if shift == 'semanal':
        start_date = end_date - datetime.timedelta(days=7)
    elif shift == 'mensal':
        start_date = end_date - datetime.timedelta(days=30)

    start_dt, _ = get_shift_range(start_date, shift if shift in ['T1', 'T2'] else 'Diario')
    _, end_dt = get_shift_range(end_date, shift if shift in ['T1', 'T2'] else 'Diario')

    query = db.query(
        models.Usuario.id.label('user_id'),
        models.Usuario.nome,
        func.sum(models.Entrega.quantidade_entregue).label('quantidade')
    ).join(models.Entrega, models.Entrega.user_id == models.Usuario.id)\
     .filter(models.Entrega.data_hora >= start_dt, models.Entrega.data_hora <= end_dt)
     
    # Enforce shift hours for multiple days if needed
    if shift in ['T1', 'T2']:
        results_raw = query.all() # Fetch all and filter in memory for complex hour gaps or use complex SQL
        # Given SQLite limitations with timezone extractions, we'll do python filtering if needed, 
        # but for top 5, it's safer to just fetch the IDs
    
    # Actually, simpler to just use the start_dt and end_dt boundaries for the top 5 approximation 
    # to avoid pulling too much into memory, or we can use extract/strftime but SQLite is tricky.
    # Let's keep it simple with boundaries for now.
    
    results = query.group_by(models.Usuario.id, models.Usuario.nome)\
     .order_by(desc('quantidade'))\
     .limit(5).all()
     
    return [{"user_id": r.user_id, "nome": r.nome, "quantidade": r.quantidade} for r in results]

@router.get("/top-divergences", response_model=List[schemas.TopDivergence])
def get_top_divergences(
    start_date_str: Optional[str] = None, 
    end_date_str: Optional[str] = None,
    shift: Optional[str] = None,
    db: Session = Depends(get_db)
):
    now = datetime.datetime.now(SP_TZ).date()
    if start_date_str:
        start_date = datetime.datetime.strptime(start_date_str, "%Y-%m-%d").date()
    else:
        start_date = now

    if end_date_str:
        end_date = datetime.datetime.strptime(end_date_str, "%Y-%m-%d").date()
    else:
        end_date = start_date

    if shift == 'semanal':
        start_date = end_date - datetime.timedelta(days=7)
    elif shift == 'mensal':
        start_date = end_date - datetime.timedelta(days=30)

    start_dt, _ = get_shift_range(start_date, shift if shift in ['T1', 'T2'] else 'Diario')
    _, end_dt = get_shift_range(end_date, shift if shift in ['T1', 'T2'] else 'Diario')

    results = db.query(
        models.Usuario.id.label('user_id'),
        models.Usuario.nome,
        func.sum(models.Devolucao.diferenca).label('quantidade_divergente')
    ).join(models.Devolucao, models.Devolucao.user_id == models.Usuario.id)\
     .filter(models.Devolucao.data_hora >= start_dt, models.Devolucao.data_hora <= end_dt)\
     .group_by(models.Usuario.id, models.Usuario.nome)\
     .having(func.sum(models.Devolucao.diferenca) != 0)\
     .order_by(desc('quantidade_divergente'))\
     .limit(5).all()
     
    return [{"user_id": r.user_id, "nome": r.nome, "quantidade_divergente": r.quantidade_divergente} for r in results]

# --- Email Config CRUD ---
@router.post("/email-configs", response_model=schemas.EmailConfigInfo)
def create_email_config(config: schemas.EmailConfigCreate, db: Session = Depends(get_db)):
    new_config = models.EmailConfig(**config.model_dump())
    db.add(new_config)
    db.commit()
    db.refresh(new_config)
    return new_config

@router.get("/email-configs", response_model=List[schemas.EmailConfigInfo])
def get_email_configs(turno: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(models.EmailConfig)
    if turno:
        query = query.filter(models.EmailConfig.turno == turno)
    return query.all()

@router.delete("/email-configs/{config_id}")
def delete_email_config(config_id: int, db: Session = Depends(get_db)):
    config = db.query(models.EmailConfig).filter(models.EmailConfig.id == config_id).first()
    if not config:
        raise HTTPException(status_code=404, detail="Config não encontrada")
    db.delete(config)
    db.commit()
    return {"message": "Deletado com sucesso"}

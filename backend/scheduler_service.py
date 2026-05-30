from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
import datetime
import pytz
import logging

from .database import SessionLocal
from .models import EmailConfig, Devolucao, Entrega, Usuario
from .routers_dashboard import get_shift_range
from .email_service import send_divergence_report
from sqlalchemy import func

logger = logging.getLogger(__name__)
SP_TZ = pytz.timezone('America/Sao_Paulo')

def gather_and_send_report(shift_name: str):
    logger.info(f"[{datetime.datetime.now()}] Iniciando a coleta de dados para o relatório: {shift_name}")
    db = SessionLocal()
    try:
        # 1. Get recipients
        configs = db.query(EmailConfig).filter(EmailConfig.turno == shift_name).all()
        emails = [c.email for c in configs]
        
        if not emails:
            logger.info(f"Nenhum email configurado para {shift_name}.")
            return

        # 2. Define Time Range
        now = datetime.datetime.now(SP_TZ).date()
        date_for_shift = now
        
        # If it's T2 running at 01:00 AM, the shift technically started yesterday!
        if shift_name == 'T2' and datetime.datetime.now(SP_TZ).hour < 5:
            date_for_shift = now - datetime.timedelta(days=1)
            
        start_dt, end_dt = get_shift_range(date_for_shift, shift_name)
        
        # 3. Gather Metrics
        divergences = db.query(Devolucao).filter(Devolucao.data_hora >= start_dt, Devolucao.data_hora <= end_dt).all()
        
        metrics = {'recebidos_total': 0, 'devolvidos_total': 0, 'divergencias_total': 0}
        for d in divergences:
            metrics['recebidos_total'] += d.quantidade_recebida
            metrics['devolvidos_total'] += d.quantidade_devolvida
            if d.diferenca != 0:
                metrics['divergencias_total'] += abs(d.diferenca)
                
        # 4. Gather Top Divergences for this shift
        top_div = db.query(
            Usuario.id.label('user_id'),
            Usuario.nome,
            func.sum(func.abs(Devolucao.diferenca)).label('quantidade_divergente')
        ).join(Devolucao, Devolucao.user_id == Usuario.id)\
         .filter(Devolucao.data_hora >= start_dt, Devolucao.data_hora <= end_dt)\
         .group_by(Usuario.id, Usuario.nome)\
         .having(func.sum(func.abs(Devolucao.diferenca)) > 0)\
         .order_by(func.sum(func.abs(Devolucao.diferenca)).desc())\
         .limit(10).all()
         
        divergences_list = [{"user_id": r.user_id, "nome": r.nome, "quantidade_divergente": r.quantidade_divergente} for r in top_div]
        
        # 5. Send Email
        send_divergence_report(emails, shift_name, metrics, divergences_list)
        
    except Exception as e:
        logger.error(f"Erro ao processar relatório {shift_name}: {e}")
    finally:
        db.close()

def start_scheduler():
    scheduler = BackgroundScheduler(timezone=SP_TZ)
    
    # T1 ends at 15:00
    scheduler.add_job(
        gather_and_send_report, 
        CronTrigger(hour=15, minute=0, timezone=SP_TZ), 
        args=['T1'],
        id='report_t1'
    )
    
    # T2 ends at 01:00
    scheduler.add_job(
        gather_and_send_report, 
        CronTrigger(hour=1, minute=0, timezone=SP_TZ), 
        args=['T2'],
        id='report_t2'
    )
    
    # Diario aggregates the whole day
    # Run at 01:05 just after T2 ends
    scheduler.add_job(
        gather_and_send_report, 
        CronTrigger(hour=1, minute=5, timezone=SP_TZ), 
        args=['Diario'],
        id='report_diario'
    )
    
    scheduler.start()
    logger.info("Scheduler de Relatórios Iniciado.")

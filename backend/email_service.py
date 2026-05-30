import logging
from typing import List

logger = logging.getLogger(__name__)

def send_divergence_report(emails: List[str], shift_name: str, metrics: dict, divergences: list):
    """
    Mock Email Service
    In a real MVP, this would use smtplib and an HTML template.
    For now, it prints to the terminal/logs so we can verify it works.
    """
    if not emails:
        logger.info(f"[EMAIL MOCK] No emails configured for shift {shift_name}. Skipping.")
        return
        
    logger.info(f"========== MOCK EMAIL: RELATÓRIO {shift_name} ==========")
    logger.info(f"To: {', '.join(emails)}")
    logger.info(f"Subject: Relatório de Divergências - {shift_name}")
    logger.info("-------------------------------------------------------")
    logger.info(f"Métricas Gerais do Turno:")
    logger.info(f"  - Total Recebidos: {metrics.get('recebidos_total', 0)}")
    logger.info(f"  - Total Devolvidos: {metrics.get('devolvidos_total', 0)}")
    logger.info(f"  - Total Divergências: {metrics.get('divergencias_total', 0)}")
    
    logger.info("\nDetalhe de Divergências Encontradas:")
    if divergences:
        for d in divergences:
            logger.info(f"  * Usuário {d['nome']} (ID {d['user_id']}): {d['quantidade_divergente']} panos de diferença")
    else:
        logger.info("  Nenhuma divergência registrada neste turno. Parabéns corporativo!")
        
    logger.info("=======================================================")

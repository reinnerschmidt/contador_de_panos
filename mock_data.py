from backend.database import SessionLocal, engine
from backend import models
from datetime import datetime, timedelta, date, time
import random

def get_random_time_for_shift(shift):
    if shift == 'T1':
        # 05:30 to 14:59
        return time(random.randint(6, 14), random.randint(0, 59))
    else:
        # 15:20 to 00:59
        h = random.choice(list(range(16, 24)) + [0])
        return time(h, random.randint(0, 59))

def create_mock_data():
    db = SessionLocal()
    
    # 1. Clear existing data
    db.query(models.Devolucao).delete()
    db.query(models.Entrega).delete()
    db.query(models.Usuario).filter(models.Usuario.role == 'user').delete()
    db.commit()
    
    # 2. Criar 150 usuários (75 T1, 75 T2)
    usuarios = []
    positions = ["P4", "P3", "P2", "P1", "IEC"]
    weights = [0.30, 0.20, 0.15, 0.15, 0.20]
    
    for i in range(1, 151):
        shift_atr = 'T1' if i <= 75 else 'T2'
        pos = random.choices(positions, weights=weights, k=1)[0]
        
        u = models.Usuario(
            cpf=f"111222333{i:03d}",
            nome=f"Colaborador {i} ({shift_atr})",
            role="user",
            posicao=pos,
            tecnologia="interior" if i % 2 == 0 else "celula",
            panos_permitidos="sontara,socosat"
        )
        db.add(u)
        usuarios.append((u, shift_atr))
    db.commit()

    # Re-fetch users to get IDs
    for u, _ in usuarios:
        db.refresh(u)
        
    # 3. Gerar entregas e devoluções para os últimos 45 dias
    hoje = datetime.now()
    data_atual = hoje - timedelta(days=45)
    
    tipos_pano = ['sontara', 'socosat']
    
    while data_atual <= hoje:
        # 0 = Monday, 5 = Saturday, 6 = Sunday
        if data_atual.weekday() < 6:
            # Selecionar uma quantidade aleatoria de usuários por dia que pegaram pano (ex: 30 a 50)
            q_users_dia = random.randint(30, 80)
            usuarios_do_dia = random.sample(usuarios, q_users_dia)
            
            for usuario, shift in usuarios_do_dia:
                horario_devolucao = get_random_time_for_shift(shift)
                # Entrega ocorre aprox 8h antes
                dt_devolucao = datetime.combine(data_atual.date(), horario_devolucao)
                dt_entrega = dt_devolucao - timedelta(hours=8)
                
                tipo = random.choice(tipos_pano)
                qtd_entregue = random.randint(1, 5) * 5 # Blocos de 5
                
                # Cria Entrega
                entrega = models.Entrega(
                    user_id=usuario.id,
                    tipo_pano=tipo,
                    quantidade_entregue=qtd_entregue,
                    data_hora=dt_entrega,
                    status="finalizado"
                )
                db.add(entrega)
                db.commit()
                db.refresh(entrega)
                
                # Divergencia: 20%
                tem_divergencia = random.random() < 0.2
                if tem_divergencia:
                    qtd_devolvida = qtd_entregue + random.choice([-2, -1, 1])
                    if qtd_devolvida < 0: qtd_devolvida = 0
                else:
                    qtd_devolvida = qtd_entregue
                    
                devolucao = models.Devolucao(
                    user_id=usuario.id,
                    entrega_id=entrega.id,
                    quantidade_recebida=qtd_entregue,
                    quantidade_devolvida=qtd_devolvida,
                    diferenca=qtd_devolvida - qtd_entregue,
                    data_hora=dt_devolucao
                )
                db.add(devolucao)
        
        data_atual += timedelta(days=1)
        db.commit() # Commit daily
        
    print("Massa de dados de 150 usuários (Fev-Mar, Seg-Sab) gerada!")
    db.close()

if __name__ == "__main__":
    models.Base.metadata.create_all(bind=engine)
    create_mock_data()

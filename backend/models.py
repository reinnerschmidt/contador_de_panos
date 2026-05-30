from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
import datetime
from .database import Base

class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    cpf = Column(String, unique=True, index=True, nullable=False)
    nome = Column(String, index=True, nullable=False)
    role = Column(String, default="user") # 'admin' ou 'user'
    posicao = Column(String)
    tecnologia = Column(String)
    panos_permitidos = Column(String) # Ex: "sontara,socosat"
    
    entregas = relationship("Entrega", back_populates="usuario")
    devolucoes = relationship("Devolucao", back_populates="usuario")

class Entrega(Base):
    __tablename__ = "entregas"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("usuarios.id"))
    tipo_pano = Column(String) # 'sontara' ou 'socosat'
    quantidade_entregue = Column(Integer)
    data_hora = Column(DateTime, default=datetime.datetime.utcnow)
    status = Column(String, default="pendente") # 'pendente' ou 'finalizada'
    
    usuario = relationship("Usuario", back_populates="entregas")

class Devolucao(Base):
    __tablename__ = "devolucoes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("usuarios.id"))
    entrega_id = Column(Integer, ForeignKey("entregas.id"))
    quantidade_recebida = Column(Integer)
    quantidade_devolvida = Column(Integer)
    diferenca = Column(Integer)
    data_hora = Column(DateTime, default=datetime.datetime.utcnow)
    
    usuario = relationship("Usuario", back_populates="devolucoes")

class EmailConfig(Base):
    __tablename__ = "email_configs"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=False)
    turno = Column(String, nullable=False) # 'T1', 'T2' ou 'Diario'

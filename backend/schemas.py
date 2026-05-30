from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

# --- Usuario ---
class UsuarioBase(BaseModel):
    cpf: str
    nome: str
    role: str = "user"
    posicao: Optional[str] = None
    tecnologia: Optional[str] = None
    panos_permitidos: Optional[str] = None

class UsuarioCreate(UsuarioBase):
    pass

class Usuario(UsuarioBase):
    id: int
    class Config:
        from_attributes = True

# --- Login ---
class LoginRequest(BaseModel):
    cpf: str
    role: str # "admin" or "user"

# --- Entrega ---
class EntregaBase(BaseModel):
    user_id: int
    tipo_pano: str
    quantidade_entregue: int

class EntregaCreate(EntregaBase):
    pass

class Entrega(EntregaBase):
    id: int
    data_hora: datetime
    status: str
    class Config:
        from_attributes = True

# --- Devolucao ---
class DevolucaoBase(BaseModel):
    user_id: int
    entrega_id: int
    quantidade_recebida: int
    quantidade_devolvida: int
    diferenca: int

class DevolucaoCreate(DevolucaoBase):
    pass

class Devolucao(DevolucaoBase):
    id: int
    data_hora: datetime
    class Config:
        from_attributes = True

# --- Relatorios & Dashboards ---
class ReportFiltroInfo(BaseModel):
    user_id: int
    entrega_id: int
    quantidade_recebida: int
    quantidade_devolvida: int
    diferenca: int
    data_hora: datetime
    class Config:
        from_attributes = True

class EmailConfigBase(BaseModel):
    email: str
    turno: str

class EmailConfigCreate(EmailConfigBase):
    pass

class EmailConfigInfo(EmailConfigBase):
    id: int
    class Config:
        from_attributes = True

class DashboardMetrics(BaseModel):
    recebidos_total: int
    devolvidos_total: int
    divergencias_total: int
    recebidos_sontara: int
    recebidos_socosat: int
    devolvidos_sontara: int
    devolvidos_socosat: int
    divergencias_sontara: int
    divergencias_socosat: int
    daily_breakdown: Optional[dict] = None
    position_breakdown: Optional[dict] = None
    technology_breakdown: Optional[dict] = None
    shift_breakdown: Optional[dict] = None

class TopUser(BaseModel):
    user_id: int
    nome: str
    quantidade: int

class TopDivergence(BaseModel):
    user_id: int
    nome: str
    quantidade_divergente: int

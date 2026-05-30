from backend.database import SessionLocal
from backend.models import Usuario

def create_gestor():
    db = SessionLocal()
    # Check if a user with role gestao already exists
    existing = db.query(Usuario).filter(Usuario.role == "gestao").first()
    if existing:
        print(f"Gestor já existe: {existing.nome} (CPF/ID: {existing.cpf})")
        return

    new_gestor = Usuario(
        cpf="gestao",
        nome="Gestor Principal",
        role="gestao",
        posicao="Gerência",
        tecnologia="Todas"
    )
    db.add(new_gestor)
    db.commit()
    print("Usuário gestor criado com sucesso!")
    print("Login: gestao")
    print("Role: Gestão / Analítico")
    db.close()

if __name__ == "__main__":
    create_gestor()

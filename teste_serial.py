# ==========================================
# SCRIPT PYTHON - LEITOR E CONTADOR
# ==========================================

import serial
import time

# A sua porta exata do Mac validada anteriormente
PORTA_SERIAL = '/dev/cu.usbmodemFX2348N1'
VELOCIDADE = 9600

# Tenta conectar com o Arduino
try:
    print(f"Tentando conectar na porta {PORTA_SERIAL}...")
    arduino = serial.Serial(PORTA_SERIAL, VELOCIDADE, timeout=1)

    # Aguarda o Arduino reiniciar e estabilizar a conexão
    time.sleep(2)
    print("Conectado com sucesso!\n")
    print("=" * 45)
    print("Aguardando a passagem dos tecidos pelo sensor...")
    print("Pressione Ctrl+C para encerrar o programa.")
    print("=" * 45)

except Exception as erro:
    print(f"\nERRO: Não foi possível conectar à porta {PORTA_SERIAL}.")
    print(f"Detalhe: {erro}")
    print("DICA: Verifique se o Monitor Serial da Arduino IDE está fechado!")
    exit()

# Variável para armazenar a contagem
total_panos = 0

# Loop principal de leitura
try:
    while True:
        # Verifica se o Arduino mandou alguma mensagem pelo cabo
        if arduino.in_waiting > 0:

            # Lê a mensagem, limpa espaços em branco e converte para texto
            mensagem = arduino.readline().decode('utf-8').strip()

            # Se a mensagem for exatamente o gatilho esperado
            if mensagem == "PANO":
                total_panos += 1
                hora_atual = time.strftime('%H:%M:%S')

                # Exibe a contagem na tela
                print(
                    f"[{hora_atual}] Pano detectado! Total processado: {total_panos}")

except KeyboardInterrupt:
    # Acontece quando você aperta Ctrl+C para parar
    print("\n\nPrograma encerrado.")
    print(f"-> CONTAGEM FINAL: {total_panos} panos registrados.")

finally:
    # Fecha a porta USB com segurança
    if 'arduino' in locals() and arduino.is_open:
        arduino.close()

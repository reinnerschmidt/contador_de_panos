import serial
import serial.tools.list_ports
import time
import threading

class SerialService:
    def __init__(self, baudrate=9600):
        self.baudrate = baudrate
        self.arduino = None
        self.is_running = False
        self.count = 0
        self.thread = None
        self.port = self.find_arduino_port()

    def find_arduino_port(self):
        ports = serial.tools.list_ports.comports()
        for p in ports:
            # Look for standard Mac Arduino nomenclature
            if "usbmodem" in p.device or "usbserial" in p.device:
                return p.device
        return '/dev/cu.usbmodemFX2348N1' # Fallback

    def connect(self):
        try:
            # Auto-update the port in case it changed after a system reset
            self.port = self.find_arduino_port()
            print(f"Buscando port do Arduino. Conectando em: {self.port}")
            self.arduino = serial.Serial(self.port, self.baudrate, timeout=1)
            time.sleep(2) # Wait for arduino to reset
            return True
        except Exception as e:
            print(f"Serial Connection Error: {e}")
            return False

    def start_reading(self):
        # Garante que SEMPRE vai zerar o contador ao clicar em Iniciar
        self.count = 0
        
        if self.is_running:
            # Em caso de aba abandonada onde a porta já está aberta, 
            # apenas reseta a contagem e os resíduos, sem religar a Thread.
            if self.arduino and self.arduino.is_open:
                self.arduino.reset_input_buffer()
            return
            
        self.is_running = True
        
        if not self.arduino or not self.arduino.is_open:
            if not self.connect():
                self.is_running = False
                return

        # Limpa qualquer resíduo depositado antes de iniciar a Thread
        if self.arduino and self.arduino.is_open:
            self.arduino.reset_input_buffer()

        def _read_loop():
            try:
                while self.is_running:
                    if self.arduino and self.arduino.in_waiting > 0:
                        mensagem = self.arduino.readline().decode('utf-8').strip()
                        if mensagem == "PANO":
                            self.count += 1
            except Exception as e:
                print(f"Error in serial thread: {e}")
            finally:
                pass

        self.thread = threading.Thread(target=_read_loop, daemon=True)
        self.thread.start()

    def stop_reading(self):
        self.is_running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2)
        
        final_count = self.count
        self.count = 0 # reset for safety
        
        # We intentionally DO NOT close the serial port here.
        # Closing and reopening the port causes the Arduino to reboot (DTR toggle).
        return final_count

    def get_count(self):
        return self.count

# Singleton instance
serial_scanner = SerialService()

import time
import threading
import random

class MockSerialService:
    def __init__(self, port='MockPort', baudrate=9600):
        self.port = port
        self.baudrate = baudrate
        self.is_running = False
        self.count = 0
        self.thread = None

    def connect(self):
        print(f"MOCK: Connected to {self.port}")
        return True

    def start_reading(self):
        if self.is_running:
            return
        
        self.count = 0
        self.is_running = True
        
        print("MOCK: Reading started")

        def _read_loop():
            # Add a random amount of panos just for mocking purposes
            panos_to_scan = random.randint(3, 8)
            print(f"MOCK: Planned to scan {panos_to_scan} panos")
            
            while self.is_running and self.count < panos_to_scan:
                time.sleep(2) # pretend it takes 2 seconds per pano
                if self.is_running:
                    self.count += 1
                    print(f"MOCK: Scanned pano! Total: {self.count}")
                    
        self.thread = threading.Thread(target=_read_loop, daemon=True)
        self.thread.start()

    def stop_reading(self):
        self.is_running = False
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2)
        
        final_count = self.count
        self.count = 0
        print(f"MOCK: Reading stopped. Final count: {final_count}")
        return final_count

    def get_count(self):
        return self.count

# To easily switch between Mock and Real, you can change this in routers_returns.py
# For MVP backend dev without physical arduino attached all the time:
serial_scanner = MockSerialService()

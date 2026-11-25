/*
  Dynamic Train Ticket Booking - Microcontroller Seat Indicator & Verification Controller
  Designed for ESP32 / ESP8266 / Arduino Wi-Fi
  
  Features:
  1. Polls the Node.js Server: GET http://<SERVER_IP>:3000/api/hardware/status
  2. Updates 3-State Seat Status LEDs:
     - YELLOW LED: Seat Booked (Awaiting Passenger QR/PIN Verification)
     - GREEN LED:  Seat Confirmed (Passenger Boarded & 2FA Verified)
     - RED LED:    Seat Vacant (Passenger missed train! Available for next station)
  3. Activates Buzzer when a seat flips to VACANT upon station departure.
  4. Optional: Supports RC522 RFID Card Reader or Pushbutton to verify seats physically.

  Wiring for ESP32 (Seat S1 Demo):
  - S1 Green LED  -> GPIO 18
  - S1 Red LED    -> GPIO 19
  - S1 Yellow LED -> GPIO 21
  - Alert Buzzer  -> GPIO 22
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h> // Library: ArduinoJson by Benoit Blanchon (v6 or v7)

// Wi-Fi Credentials (Change to your Wi-Fi or Mobile Hotspot)
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// Server Configuration (Replace with your computer's IP address)
const char* serverUrl = "http://10.209.161.209:3000/api/hardware/status";
const char* verifyUrl = "http://10.209.161.209:3000/api/hardware/verify";

// Pin Definitions
#define PIN_S1_GREEN   18
#define PIN_S1_RED     19
#define PIN_S1_YELLOW  21
#define PIN_BUZZER     22

unsigned long lastPollTime = 0;
const unsigned long pollInterval = 1500; // 1.5 seconds

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("\n--- Dynamic Train Seat Controller (ESP32) ---");

  pinMode(PIN_S1_GREEN, OUTPUT);
  pinMode(PIN_S1_RED, OUTPUT);
  pinMode(PIN_S1_YELLOW, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  // Initial Lamp Test (Turn all ON for 1 sec)
  digitalWrite(PIN_S1_GREEN, HIGH);
  digitalWrite(PIN_S1_RED, HIGH);
  digitalWrite(PIN_S1_YELLOW, HIGH);
  delay(1000);
  digitalWrite(PIN_S1_GREEN, LOW);
  digitalWrite(PIN_S1_RED, LOW);
  digitalWrite(PIN_S1_YELLOW, LOW);

  // Connect to Wi-Fi
  WiFi.begin(ssid, password);
  Serial.print("Connecting to Wi-Fi");
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 25) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[Wi-Fi] Connected successfully!");
    Serial.print("[Wi-Fi] IP Address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n[Wi-Fi] Connection failed. Running in demo mode.");
  }
}

void loop() {
  if (millis() - lastPollTime >= pollInterval) {
    lastPollTime = millis();
    pollServerSeatStatus();
  }
}

void pollServerSeatStatus() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(serverUrl);
  int httpCode = http.GET();

  if (httpCode == HTTP_CODE_OK) {
    String payload = http.getString();
    
    // Parse JSON
    DynamicJsonDocument doc(2048);
    DeserializationError error = deserializeJson(doc, payload);

    if (!error) {
      const char* rawLeds = doc["rawLeds"]; // e.g. "11112"
      const char* station = doc["currentStation"];
      JsonObject s1 = doc["seats"]["S1"];
      int s1Status = s1["statusCode"]; // 0 = Booked, 1 = Confirmed, 2 = Vacant
      int s1Buzzer = s1["buzzer"];

      Serial.print("[STATION: ");
      Serial.print(station);
      Serial.print("] S1 Code: ");
      Serial.print(s1Status);
      Serial.print(" | Raw LEDs: ");
      Serial.println(rawLeds);

      // Update Physical Hardware LEDs
      if (s1Status == 1) {
        // CONFIRMED (Green)
        digitalWrite(PIN_S1_GREEN, HIGH);
        digitalWrite(PIN_S1_RED, LOW);
        digitalWrite(PIN_S1_YELLOW, LOW);
        digitalWrite(PIN_BUZZER, LOW);
      } else if (s1Status == 2) {
        // VACANT (Red + Alert)
        digitalWrite(PIN_S1_GREEN, LOW);
        digitalWrite(PIN_S1_RED, HIGH);
        digitalWrite(PIN_S1_YELLOW, LOW);
        
        // Pulse Buzzer once
        tone(PIN_BUZZER, 1000, 200);
      } else {
        // BOOKED (Yellow)
        digitalWrite(PIN_S1_GREEN, LOW);
        digitalWrite(PIN_S1_RED, LOW);
        digitalWrite(PIN_S1_YELLOW, HIGH);
        digitalWrite(PIN_BUZZER, LOW);
      }
    } else {
      Serial.println("JSON parse failed");
    }
  } else {
    Serial.printf("[HTTP] GET failed, error: %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
}

// Function to simulate physical RFID/Keypad verification from Microcontroller
void verifySeatHardware(const char* seatId, const char* pin) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(verifyUrl);
  http.addHeader("Content-Type", "application/json");

  String requestBody = "{\"seatId\":\"" + String(seatId) + "\",\"pin\":\"" + String(pin) + "\"}";
  int httpCode = http.POST(requestBody);

  if (httpCode == HTTP_CODE_OK) {
    Serial.println("Seat verified via ESP32 successfully!");
  } else {
    Serial.printf("Verification failed: %d\n", httpCode);
  }

  http.end();
}

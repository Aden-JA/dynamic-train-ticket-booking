# 🚆 Dynamic Train Ticket Booking System with 2-Factor Seat Verification
### Real-Time Seat Occupancy Detection, 20-Second Decision Grace Period, & Dynamic Waitlist Re-Allocation

[![Node.js](https://img.shields.io/badge/Node.js-v20.18-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-5.3.0-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![WebSockets](https://img.shields.io/badge/WebSocket-Real--Time-010101?logo=socket.io&logoColor=white)](https://github.com/websockets/ws)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v3.4-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![IoT Ready](https://img.shields.io/badge/IoT-ESP32%20%2F%20Arduino-FF6F00?logo=arduino&logoColor=white)](arduino/)

An autonomous, full-stack, real-time railway seat management platform. Built to solve the **"Ghost Berth"** problem where passengers who miss train departures leave seats empty for entire journeys while waitlisted commuters at intermediate stations remain stranded.

---

## 📸 Output Screenshots & System Previews

| Screenshot 1 | Screenshot 2 |
| :---: | :---: |
| ![Preview 1](output%20screenshots/1.png) | ![Preview 2](output%20screenshots/2.png) |

| Screenshot 3 | Screenshot 4 |
| :---: | :---: |
| ![Preview 3](output%20screenshots/3.png) | ![Preview 4](output%20screenshots/4.png) |

| Screenshot 5 | Screenshot 6 |
| :---: | :---: |
| ![Preview 5](output%20screenshots/5.png) | ![Preview 6](output%20screenshots/6.png) |

| Interface | Description | Live URL |
| :--- | :--- | :--- |
| **🎛️ Admin Dashboard** | Real-time seat matrix, route tracker, departure simulator, and audio alerts | [`/`](http://localhost:3000) |
| **📱 Mobile 2FA Verification** | 4-digit PIN verification with **"SEAT TAKEN SUCCESSFULLY"** banner | [`/verify/:seatId`](http://localhost:3000/verify/S1) |
| **⏳ 20s Grace Period UI** | Interactive decision window with live countdown timer | [`/verify/:seatId`](http://localhost:3000/verify/S2) |
| **🎟️ Printable QR Passes** | 5 IRCTC e-tickets with vector QR codes & IP auto-discovery | [`/qrs`](http://localhost:3000/qrs) |
| **⚡ Dynamic Booking Portal** | Instant reservation for waitlist passengers at upcoming stops | [`/book`](http://localhost:3000/book) |
| **👮 TTE Handheld Terminal** | Onboard ticket examiner manifest & no-show management | [`/tte`](http://localhost:3000/tte) |
| **📷 In-App Camera Scanner** | Real-time HTML5 video QR barcode scanner | [`/scan`](http://localhost:3000/scan) |

---

## 🌟 Key Features

### 1. 2-Factor Seat Presence Verification (2FA)
- Every physical train berth is affixed with a unique QR code pointing to `http://[IP]:3000/verify/:seatId`.
- Passenger boards the train, scans the seat QR with their smartphone camera, and enters their **private 4-digit ticket PIN** (e.g., S1: `1111`, S2: `2222`).
- Upon match, the seat status changes from `Booked` $\to$ `Confirmed`, displaying a prominent **`SEAT TAKEN SUCCESSFULLY`** boarding confirmation pass and sounding an authentic arrival chime.

### 2. 20-Second Decision Warning & 1-Station Break Protocol
- When the train departs a station (via manual trigger or automated timer):
  - Any seat that has **not been verified** enters an automated **`Warning`** grace state.
  - A server-side non-blocking countdown timer ticks down from **20 seconds** across all clients via WebSockets.
  - The passenger's mobile verification screen displays a prominent alert:
    > *"You did not scan your seat QR at Chennai Central. Will you board from next stop (Arakkonam Jn)?"*
  - **Option A ("Yes, Board Next Stop"):** Passenger is granted a **1-Station Break** (`Held` status). The seat is reserved until the upcoming station.
  - **Option B ("No, Release Seat") or Timer Expiry (20s):** The seat automatically transitions to **`Vacant`**, freeing the berth for intermediate dynamic booking!

### 3. Dynamic Leftover Seat Re-Allocation Engine
- Passengers waiting at intermediate stations (e.g., Arakkonam, Katpadi) can access the dynamic booking portal (`/book`) or be booked directly via the Admin Dashboard modal.
- The system generates a brand new **PNR** (e.g. `DYN-842910`) and a fresh random **4-digit PIN** (e.g. `9946`), setting the seat back to `Booked`.

### 4. IoT & Microcontroller Hardware Integration
- Compact REST endpoint (`GET /api/hardware/status`) designed for ESP32/Arduino microcontrollers with physical LED indicators over berths:
  - `0` = Booked (Yellow LED)
  - `1` = Confirmed (Green LED)
  - `2` = Vacant (Red LED + Warning Buzzer)
  - `3` = Warning (Orange Blinking LED)
  - `4` = Held (Blue LED)
- Returns an ultra-compact serial bitmask (e.g. `rawLeds: "14033"`) parsable in $O(1)$ time by 8-bit microcontrollers.

---

## 🔄 System Architecture & Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> Booked: Train Manifest Initialized at Chennai Central
    
    Booked --> Confirmed: QR Scanned + PIN Verified (SEAT TAKEN SUCCESSFULLY)
    Booked --> Warning: Train Departs Station Without QR Scan
    
    Warning --> Confirmed: Late PIN Verification (Passenger Rushes In)
    Warning --> Held: Passenger Opts for 'Board at Next Stop' (within 20s)
    Warning --> Vacant: 20s Timer Expires OR Passenger Declines
    
    Held --> Confirmed: Scanned & Verified at Next Station
    Held --> Vacant: Train Departs Next Stop Without Check-In
    
    Vacant --> Booked: Re-Allocated to Next-Stop Waitlist Passenger (New PIN & PNR)
    Confirmed --> [*]: Train Reaches Destination (Bengaluru City)
```

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Backend & API** | Node.js (v20+), Express.js (5.x), REST API |
| **Real-Time Communication** | Native WebSockets (`ws`) with auto-reconnecting HTTP polling fallback (1,200ms) |
| **Frontend UI** | HTML5, Tailwind CSS (JIT via CDN), Lucide Vector Icons, CSS Animations |
| **Audio Synthesis** | HTML5 Web Audio API (Sine/Triangle oscillators for railway chimes and alarms) |
| **QR Code Engine** | `qrcode` (Dynamic vector data URLs), `jsQR` (In-browser camera stream decoder) |
| **Hardware** | ESP32 / ESP8266 / Arduino C++ (`arduino/esp32_train_seat_controller.ino`) |

---

## 🚀 Quickstart Guide

### Prerequisites
- Node.js v18 or higher (Portable Node.js included in the environment)
- A modern web browser (Chrome, Edge, Safari, Firefox)
- (Optional) Mobile phone connected to the same Wi-Fi / Hotspot for real camera scanning

### Installation & Launch

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Aden-JA/dynamic-train-ticket-booking.git
   cd dynamic-train-ticket-booking
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the server:**
   ```bash
   npm start
   ```
   *(Or double-click `start-server.bat` on Windows)*

4. **Access the application:**
   - **Localhost:** [http://localhost:3000](http://localhost:3000)
   - **Mobile Hotspot:** Open the URL printed in the console (e.g. `http://10.90.225.209:3000`)

---

## 📱 Interactive Demonstration Walkthrough

```mermaid
sequenceDiagram
    autonumber
    actor Passenger
    actor Tester as Admin / Tester
    participant Dashboard as Admin Dashboard (/)
    participant Server as Node.js Backend (server.js)
    participant Mobile as Mobile Verification (/verify/S1)
    participant Booking as Passenger Portal (/book)

    Tester->>Dashboard: Open Lobby (All 5 seats Booked)
    Passenger->>Mobile: Scans S1 QR & Enters PIN 1111
    Mobile->>Server: POST /api/verify { seatId: "S1", pin: "1111" }
    Server-->>Mobile: "SEAT TAKEN SUCCESSFULLY"
    Server-->>Dashboard: WebSocket State Broadcast (S1 -> Confirmed)
    Tester->>Dashboard: Clicks "Simulate Station Departure"
    Server->>Server: S2-S5 enter Warning (20s countdown starts)
    Server-->>Dashboard: Real-Time Timer Broadcast
    Passenger->>Mobile: Opens S2 -> Clicks "Board Next Stop"
    Mobile->>Server: POST /api/seat/decision { seatId: "S2", decision: "next_station" }
    Server-->>Dashboard: S2 turns HELD (Blue)
    Note over Server: 20s Timer Expires on S3, S4, S5
    Server->>Server: S3, S4, S5 turn VACANT (Red)
    Tester->>Booking: Opens /book (Claims Vacant S3)
    Booking->>Server: POST /api/book-vacant { seatId: "S3", name: "Ramesh" }
    Server-->>Booking: Issues new PIN (e.g. 9946) & PNR
    Server-->>Dashboard: S3 returns to BOOKED (Yellow)
```

1. **Step 1:** Open [http://localhost:3000/qrs](http://localhost:3000/qrs) to display the 5 printable ticket cards.
2. **Step 2:** Scan Seat **S1** using your phone and enter PIN **`1111`**. Observe the green **"SEAT TAKEN SUCCESSFULLY"** banner.
3. **Step 3:** Leave Seats **S2–S5** unverified and click **"Simulate Station Departure"** on the Admin Dashboard.
4. **Step 4:** Watch the live **20-second warning countdown** trigger on unverified seats.
5. **Step 5:** On Seat **S2**, select **"Board Next Stop"** $\to$ status transitions to **`Held`** (1-station break).
6. **Step 6:** Allow Seats **S3, S4, S5** to count down to 0 $\to$ they automatically flip to **`Vacant`**.
7. **Step 7:** Open [http://localhost:3000/book](http://localhost:3000/book) or click **"Book Leftover Seat"** on the dashboard to immediately re-allocate a vacant berth to an intermediate waitlist commuter with a new PIN!

---

## 📡 REST API Reference

| Endpoint | Method | Body / Params | Description |
| :--- | :--- | :--- | :--- |
| `/api/seats` | `GET` | — | Returns live manifest, station stepper, logs, and notification feeds. |
| `/api/seats/:id` | `GET` | `id` (e.g. `S1`) | Returns single seat metadata and verification status. |
| `/api/verify` | `POST` | `{ seatId, pin }` | 2FA verification from mobile QR scan. Returns `"SEAT TAKEN SUCCESSFULLY"`. |
| `/api/depart` | `POST` | — | Simulates train departure; triggers 20s warning grace period on unverified seats. |
| `/api/seat/decision` | `POST` | `{ seatId, decision }` | Accepts `'next_station'` (seat `Held`) or `'cancel'` (seat `Vacant`). |
| `/api/book-vacant` | `POST` | `{ seatId, passengerName, phone }` | Instant dynamic reservation for intermediate station passengers. |
| `/api/reallocate` | `POST` | `{ seatId, newPassengerName }` | Admin re-allocation endpoint. |
| `/api/reset` | `POST` | — | Resets system to Chennai Central with all 5 seats `Booked`. |
| `/api/network-ip` | `GET` | — | Auto-discovers local Wi-Fi/Hotspot IP for phone camera QR binding. |
| `/api/hardware/status` | `GET` | — | IoT endpoint returning seat status and compact `rawLeds` bitmask. |
| `/api/hardware/verify` | `POST` | `{ seatId, rfidTag, pin }` | Microcontroller RFID/NFC/Keypad verification. |

---

## 🔌 Hardware Circuit & Pinout (ESP32)

To connect physical berth indicator LEDs to the backend server:

```
 ESP32 GPIO         Component                 Indication
 ------------       -----------------------   -----------------------------
 GPIO 25    --->   Seat S1 LED (Bi-Color)    GREEN (Confirmed) / RED (Vacant)
 GPIO 26    --->   Seat S2 LED (Bi-Color)    GREEN (Confirmed) / RED (Vacant)
 GPIO 27    --->   Seat S3 LED (Bi-Color)    GREEN (Confirmed) / RED (Vacant)
 GPIO 14    --->   Seat S4 LED (Bi-Color)    GREEN (Confirmed) / RED (Vacant)
 GPIO 12    --->   Seat S5 LED (Bi-Color)    GREEN (Confirmed) / RED (Vacant)
 GPIO 13    --->   Warning LED (Orange)      Pulsing (20s Decision Window)
 GPIO 33    --->   Piezo Buzzer              Departure Alert / No-Show Alarm
```

*(See [`arduino/esp32_train_seat_controller.ino`](arduino/esp32_train_seat_controller.ino) for complete C++ source code).*

---

## 📄 License
This project is licensed under the **MIT License** — feel free to use, modify, and distribute for academic and engineering projects.

**Author:** [Aden-JA](https://github.com/Aden-JA)

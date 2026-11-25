const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Train Stations along Chennai -> Bangalore Route
const STATIONS = [
  { id: 1, name: "Chennai Central (MAS)", code: "MAS", stopOrder: 1 },
  { id: 2, name: "Arakkonam Jn (AJJ)", code: "AJJ", stopOrder: 2 },
  { id: 3, name: "Katpadi Jn (KPD)", code: "KPD", stopOrder: 3 },
  { id: 4, name: "Jolarpettai Jn (JTJ)", code: "JTJ", stopOrder: 4 },
  { id: 5, name: "Bangarapet Jn (BWT)", code: "BWT", stopOrder: 5 },
  { id: 6, name: "Bengaluru City (SBC)", code: "SBC", stopOrder: 6 }
];

// Initial Data Model (Seats & PINs)
const INITIAL_SEATS = [
  {
    id: "S1",
    seatNumber: "Seat 1",
    seatType: "Window",
    coach: "B1",
    status: "Booked", // "Booked", "Confirmed", "Vacant"
    pin: "1111",
    passenger: {
      name: "Rajesh Kumar",
      pnr: "4218-992011",
      age: 29,
      gender: "Male",
      from: "Chennai Central (MAS)",
      to: "Bengaluru City (SBC)"
    },
    verifiedAt: null,
    history: []
  },
  {
    id: "S2",
    seatNumber: "Seat 2",
    seatType: "Middle",
    coach: "B1",
    status: "Booked",
    pin: "2222",
    passenger: {
      name: "Priya Sharma",
      pnr: "4218-992012",
      age: 26,
      gender: "Female",
      from: "Chennai Central (MAS)",
      to: "Bengaluru City (SBC)"
    },
    verifiedAt: null,
    history: []
  },
  {
    id: "S3",
    seatNumber: "Seat 3",
    seatType: "Aisle",
    coach: "B1",
    status: "Booked",
    pin: "3333",
    passenger: {
      name: "Suresh Verma",
      pnr: "4218-992013",
      age: 45,
      gender: "Male",
      from: "Chennai Central (MAS)",
      to: "Katpadi Jn (KPD)"
    },
    verifiedAt: null,
    history: []
  },
  {
    id: "S4",
    seatNumber: "Seat 4",
    seatType: "Aisle",
    coach: "B1",
    status: "Booked",
    pin: "4444",
    passenger: {
      name: "Ananya Rao",
      pnr: "4218-992014",
      age: 23,
      gender: "Female",
      from: "Chennai Central (MAS)",
      to: "Bengaluru City (SBC)"
    },
    verifiedAt: null,
    history: []
  },
  {
    id: "S5",
    seatNumber: "Seat 5",
    seatType: "Window",
    coach: "B1",
    status: "Booked",
    pin: "5555",
    passenger: {
      name: "Karthik Sundaram",
      pnr: "4218-992015",
      age: 34,
      gender: "Male",
      from: "Chennai Central (MAS)",
      to: "Bengaluru City (SBC)"
    },
    verifiedAt: null,
    history: []
  }
];

// In-Memory Database State
let state = {
  trainNumber: "12607",
  trainName: "Lalbagh Superfast Express",
  route: "Chennai Central (MAS) ➔ Bengaluru City (SBC)",
  currentStationIndex: 0,
  stations: STATIONS,
  seats: JSON.parse(JSON.stringify(INITIAL_SEATS)),
  activityLogs: [
    {
      id: 1,
      timestamp: new Date().toLocaleTimeString(),
      type: "SYSTEM",
      message: "Train #12607 system initialized at Chennai Central (MAS). All 5 seats set to 'Booked'."
    }
  ],
  notifications: [
    {
      id: 1,
      timestamp: new Date().toLocaleTimeString(),
      to: "All Passengers",
      phone: "SYSTEM",
      type: "SYSTEM_INIT",
      message: "Train #12607 manifest loaded at Chennai Central. Please verify your seat upon boarding via QR scan."
    }
  ]
};

// Helper: Add outbound passenger notification
function addNotification(to, phone, type, message) {
  state.notifications.push({
    id: Date.now(),
    timestamp: new Date().toLocaleTimeString(),
    to,
    phone: phone || "9876543210",
    type,
    message
  });
}

// 20-Second Decision Warning Countdown Timer
let warningTimer = null;

function startWarningTimer() {
  if (warningTimer) {
    clearInterval(warningTimer);
    warningTimer = null;
  }

  warningTimer = setInterval(() => {
    const warningSeats = state.seats.filter(s => s.status === 'Warning');
    if (warningSeats.length === 0) {
      clearInterval(warningTimer);
      warningTimer = null;
      return;
    }

    warningSeats.forEach(seat => {
      if (typeof seat.warningSecondsRemaining !== 'number') {
        seat.warningSecondsRemaining = 20;
      }

      if (seat.warningSecondsRemaining > 0) {
        seat.warningSecondsRemaining--;
      }

      // If timer hits 0: Seat automatically transitions to VACANT!
      if (seat.warningSecondsRemaining <= 0) {
        seat.status = 'Vacant';
        seat.warningSecondsRemaining = 0;
        seat.vacantTimestamp = new Date().toLocaleTimeString();
        seat.history.push({
          action: "20S_DECISION_EXPIRED",
          timestamp: seat.vacantTimestamp,
          station: seat.warningStation || STATIONS[state.currentStationIndex]?.name
        });

        addLog("WARNING_EXPIRED", `⏰ 20s Decision Window Expired: Seat ${seat.id} (${seat.passenger ? seat.passenger.name : 'Passenger'}) marked VACANT. Released for dynamic booking!`);
        addNotification(
          seat.passenger ? seat.passenger.name : "Passenger",
          "9876543210",
          "SEAT_RELEASED",
          `⚠️ 20-second decision timer expired. Seat ${seat.id} has been released and is now open for booking at ${STATIONS[state.currentStationIndex]?.name}.`
        );
      }
    });

    broadcastState();
  }, 1000);
}

// Helper: Broadcast state to all WebSocket clients
function broadcastState() {
  const payload = JSON.stringify({
    type: "STATE_UPDATE",
    data: getPublicState()
  });

  wss.clients.forEach(client => {
    if (client.readyState === 1) { // OPEN
      client.send(payload);
    }
  });
}

// Helper: Return sanitized state
function getPublicState() {
  return {
    trainNumber: state.trainNumber,
    trainName: state.trainName,
    route: state.route,
    currentStationIndex: state.currentStationIndex,
    currentStation: STATIONS[state.currentStationIndex],
    nextStation: STATIONS[state.currentStationIndex + 1] || null,
    totalStations: STATIONS.length,
    stations: STATIONS,
    seats: state.seats,
    activityLogs: state.activityLogs.slice(-20), // last 20 logs
    notifications: state.notifications.slice(-15) // last 15 SMS/WhatsApp notifications
  };
}

// Helper: Add activity log
function addLog(type, message) {
  state.activityLogs.push({
    id: Date.now(),
    timestamp: new Date().toLocaleTimeString(),
    type,
    message
  });
}

// WebSocket Connection Handler
wss.on('connection', (ws) => {
  // Send initial state upon connection
  ws.send(JSON.stringify({
    type: "INITIAL_STATE",
    data: getPublicState()
  }));

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      if (data.type === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG' }));
      }
    } catch (e) {
      // ignore invalid messages
    }
  });
});

// Detect Local IPv4 Network Addresses for Phone Scanning
function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      // Skip internal (127.0.0.1) and non-ipv4
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push({ name, address: net.address });
      }
    }
  }
  return addresses;
}

// ================= API ROUTES =================

// 1. GET /api/seats - Get live train & seats state
app.get('/api/seats', (req, res) => {
  res.json({
    success: true,
    ...getPublicState()
  });
});

// 2. GET /api/seats/:id - Get single seat info
app.get('/api/seats/:id', (req, res) => {
  const seat = state.seats.find(s => s.id.toUpperCase() === req.params.id.toUpperCase());
  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  // Return seat info without revealing PIN if needed, but for demo we can include it
  res.json({
    success: true,
    seat: {
      id: seat.id,
      seatNumber: seat.seatNumber,
      seatType: seat.seatType,
      coach: seat.coach,
      status: seat.status,
      passenger: seat.passenger,
      verifiedAt: seat.verifiedAt,
      // Provide PIN for test/demo reference
      pin: seat.pin
    },
    trainName: state.trainName,
    currentStation: STATIONS[state.currentStationIndex]
  });
});

// 3. POST /api/verify - 2-Factor PIN Verification from Mobile QR
app.post('/api/verify', (req, res) => {
  const { seatId, pin } = req.body;

  if (!seatId || !pin) {
    return res.status(400).json({
      success: false,
      message: "Seat ID and 4-digit PIN are required."
    });
  }

  const seat = state.seats.find(s => s.id.toUpperCase() === seatId.toUpperCase());
  if (!seat) {
    return res.status(404).json({
      success: false,
      message: `Seat ${seatId} was not found in the train manifest.`
    });
  }

  // Check if seat is already Confirmed
  if (seat.status === 'Confirmed') {
    return res.status(400).json({
      success: false,
      message: `Seat ${seat.id} is ALREADY CONFIRMED by ${seat.passenger.name}. Verification was completed at ${seat.verifiedAt}.`
    });
  }

  // Check if seat is already Vacant
  if (seat.status === 'Vacant') {
    return res.status(400).json({
      success: false,
      message: `Seat ${seat.id} is VACANT. Passenger missed train departure. This seat is available for dynamic booking at the next station.`
    });
  }

  // Validate 4-digit PIN
  const cleanPin = String(pin).trim();
  if (cleanPin !== seat.pin) {
    addLog("SECURITY", `Failed PIN attempt on Seat ${seat.id} (Entered: ${cleanPin})`);
    broadcastState();
    return res.status(401).json({
      success: false,
      message: "Invalid PIN! Please check the 4-digit PIN on your Ticket Pass and try again."
    });
  }

  // Successful Verification: Booked / Warning / Held -> Confirmed
  const prevStatus = seat.status;
  seat.status = "Confirmed";
  seat.warningSecondsRemaining = 0;
  seat.verifiedAt = new Date().toLocaleTimeString();
  seat.history.push({
    action: "VERIFIED",
    fromStatus: prevStatus,
    timestamp: seat.verifiedAt,
    station: STATIONS[state.currentStationIndex].name
  });

  addLog("VERIFICATION", `✅ SEAT TAKEN SUCCESSFULLY: Seat ${seat.id} verified by ${seat.passenger.name} using PIN ${seat.pin}. Status: CONFIRMED.`);

  addNotification(
    seat.passenger.name,
    seat.passenger.phone || "9876543210",
    "SEAT_TAKEN_SUCCESSFULLY",
    `✅ SEAT TAKEN SUCCESSFULLY: IRCTC 2FA verification complete for Seat ${seat.id} (Coach ${seat.coach}). Welcome aboard ${state.trainName}!`
  );

  // Broadcast real-time update immediately!
  broadcastState();

  return res.json({
    success: true,
    title: "SEAT TAKEN SUCCESSFULLY",
    message: `SEAT TAKEN SUCCESSFULLY! Welcome aboard ${state.trainName}.`,
    seat: {
      id: seat.id,
      seatNumber: seat.seatNumber,
      coach: seat.coach,
      status: seat.status,
      passenger: seat.passenger,
      verifiedAt: seat.verifiedAt
    }
  });
});

// 4. POST /api/depart - Simulate Station Departure with 20s Decision Grace Period
app.post('/api/depart', (req, res) => {
  const currentStationName = STATIONS[state.currentStationIndex].name;
  let warningCount = 0;
  let vacantCount = 0;
  const warningSeats = [];
  const newlyVacantSeats = [];

  const nextStationIndex = state.currentStationIndex < STATIONS.length - 1 
    ? state.currentStationIndex + 1 
    : state.currentStationIndex;
  const nextStationName = STATIONS[nextStationIndex].name;

  state.seats.forEach(seat => {
    // If seat was Held (1-station break from previous stop) and STILL not verified, its grace period is expired -> VACANT
    if (seat.status === 'Held') {
      seat.status = 'Vacant';
      seat.warningSecondsRemaining = 0;
      seat.missedAtStation = currentStationName;
      seat.vacantTimestamp = new Date().toLocaleTimeString();
      seat.history.push({
        action: "HELD_SEAT_EXPIRED",
        timestamp: seat.vacantTimestamp,
        station: currentStationName
      });
      vacantCount++;
      newlyVacantSeats.push(seat.id);

      addNotification(
        seat.passenger.name,
        seat.passenger.phone || "9876543210",
        "HELD_EXPIRED",
        `⚠️ IRCTC Notice: 1-station hold on Seat ${seat.id} expired at ${currentStationName}. Seat released for dynamic booking.`
      );
    }
    // If seat is Booked (unverified): Enter 20-Second Decision Warning Window!
    else if (seat.status === 'Booked') {
      seat.status = 'Warning';
      seat.warningSecondsRemaining = 20;
      seat.warningStation = currentStationName;
      seat.heldForStation = nextStationName;
      seat.history.push({
        action: "20S_WARNING_STARTED",
        timestamp: new Date().toLocaleTimeString(),
        station: currentStationName
      });
      warningCount++;
      warningSeats.push(seat.id);

      addNotification(
        seat.passenger.name,
        seat.passenger.phone || "9876543210",
        "WARNING_20S",
        `⚠️ WARNING: Train departed ${currentStationName}. Seat ${seat.id} not verified! You have 20 seconds to confirm if you will board at next stop (${nextStationName}) or seat will be released!`
      );
    }
  });

  // Advance station index if not at destination
  if (state.currentStationIndex < STATIONS.length - 1) {
    state.currentStationIndex++;
  }

  const approachingStation = STATIONS[state.currentStationIndex].name;

  if (warningCount > 0) {
    addLog("DEPARTURE", `🚆 Train departed ${currentStationName}. 20s Warning started for ${warningCount} seat(s) [${warningSeats.join(', ')}]. Passenger has 20s to choose boarding at ${approachingStation}.`);
    startWarningTimer();
  } else if (vacantCount > 0) {
    addLog("DEPARTURE", `🚆 Train departed ${currentStationName}. ${vacantCount} held seat(s) transitioned to VACANT. Approaching ${approachingStation}.`);
  } else {
    addLog("DEPARTURE", `🚆 Train departed ${currentStationName}. All active seats verified. Approaching ${approachingStation}.`);
  }

  broadcastState();

  res.json({
    success: true,
    message: warningCount > 0
      ? `Train departed ${currentStationName}. 20-Second Grace Period active for ${warningCount} unverified seat(s)!`
      : `Train departed ${currentStationName}. Approaching ${approachingStation}.`,
    departedFrom: currentStationName,
    currentStation: approachingStation,
    warningCount,
    warningSeats,
    vacantCount,
    newlyVacantSeats,
    seats: state.seats
  });
});

// 4B. POST /api/seat/decision - Passenger 20s Warning Decision (Next Station Break vs Cancel)
app.post('/api/seat/decision', (req, res) => {
  const { seatId, decision } = req.body;

  if (!seatId || !decision) {
    return res.status(400).json({
      success: false,
      message: "seatId and decision ('next_station' or 'cancel') are required."
    });
  }

  const seat = state.seats.find(s => s.id.toUpperCase() === seatId.toUpperCase());
  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  if (seat.status !== 'Warning') {
    return res.status(400).json({
      success: false,
      message: `Seat ${seat.id} is not in Warning state. Current status: ${seat.status}`
    });
  }

  const targetStation = STATIONS[state.currentStationIndex]?.name || "Next Station";

  if (decision === 'next_station') {
    // 1-Station Break Granted!
    seat.status = 'Held';
    seat.warningSecondsRemaining = 0;
    seat.history.push({
      action: "1_STATION_BREAK_GRANTED",
      station: targetStation,
      timestamp: new Date().toLocaleTimeString()
    });

    addLog("SEAT_HELD", `🚆 1-Station Break Confirmed: Seat ${seat.id} HELD for ${seat.passenger.name} to board at ${targetStation}.`);
    addNotification(
      seat.passenger.name,
      seat.passenger.phone || "9876543210",
      "STATION_BREAK_GRANTED",
      `✅ 1-Station Break Confirmed: Seat ${seat.id} is held for you until ${targetStation}. Please board and scan the QR code to verify!`
    );

    broadcastState();
    return res.json({
      success: true,
      message: `1-Station break granted! Seat ${seat.id} is held for you until ${targetStation}.`,
      seat
    });
  } else if (decision === 'cancel') {
    // Passenger voluntarily cancelled / gives up seat
    seat.status = 'Vacant';
    seat.warningSecondsRemaining = 0;
    seat.vacantTimestamp = new Date().toLocaleTimeString();
    seat.history.push({
      action: "VOLUNTARY_CANCEL",
      station: targetStation,
      timestamp: seat.vacantTimestamp
    });

    addLog("REALLOCATE", `Seat ${seat.id} released by passenger ${seat.passenger.name}. Now VACANT for dynamic booking.`);
    addNotification(
      seat.passenger.name,
      seat.passenger.phone || "9876543210",
      "SEAT_RELEASED",
      `Seat ${seat.id} has been released and is now available for dynamic booking.`
    );

    broadcastState();
    return res.json({
      success: true,
      message: `Seat ${seat.id} has been released and marked Vacant.`,
      seat
    });
  } else {
    return res.status(400).json({
      success: false,
      message: "Invalid decision. Choose 'next_station' or 'cancel'."
    });
  }
});

// 5. POST /api/reset - Revert all seats to Booked for testing
app.post('/api/reset', (req, res) => {
  if (warningTimer) {
    clearInterval(warningTimer);
    warningTimer = null;
  }

  state.currentStationIndex = 0;
  state.seats = JSON.parse(JSON.stringify(INITIAL_SEATS));
  state.seats.forEach(s => {
    s.warningSecondsRemaining = 0;
  });

  addLog("RESET", "🔄 System reset to initial state. All 5 seats set to 'Booked' at Chennai Central.");

  broadcastState();

  res.json({
    success: true,
    message: "System has been reset. All 5 seats are now Booked at Chennai Central.",
    ...getPublicState()
  });
});

// 6. POST /api/reallocate - Book a vacant seat for next passenger
app.post('/api/reallocate', (req, res) => {
  const { seatId, newPassengerName } = req.body;
  const seat = state.seats.find(s => s.id.toUpperCase() === seatId.toUpperCase());

  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  if (seat.status !== 'Vacant') {
    return res.status(400).json({ success: false, message: `Only Vacant seats can be re-allocated. Current status: ${seat.status}` });
  }

  const currentStation = STATIONS[state.currentStationIndex];
  const newName = newPassengerName ? newPassengerName.trim() : `Waitlist Passenger (${currentStation.code})`;
  const newPin = Math.floor(1000 + Math.random() * 9000).toString();
  const newPnr = `WL-${Math.floor(100000 + Math.random() * 900000)}`;

  seat.status = 'Booked';
  seat.pin = newPin;
  seat.warningSecondsRemaining = 0;
  seat.missedAtStation = null;
  seat.vacantTimestamp = null;
  seat.passenger = {
    name: newName,
    pnr: newPnr,
    phone: "9876543210",
    age: 30,
    gender: "M",
    from: currentStation.name,
    to: "Bengaluru City (SBC)"
  };
  seat.verifiedAt = null;

  addLog("REALLOCATE", `🎫 Vacant Seat ${seat.id} re-allocated to ${newName} boarding at ${currentStation.name} with new PIN ${newPin}.`);

  broadcastState();

  res.json({
    success: true,
    message: `Seat ${seat.id} successfully re-allocated to ${newName}. New PIN: ${newPin}.`,
    seat,
    pnr: newPnr,
    pin: newPin
  });
});

// 7. GET /api/network-ip - Return local IP addresses for phone QR scanning
app.get('/api/network-ip', (req, res) => {
  const ips = getLocalIpAddresses();
  const host = req.get('host');
  res.json({
    success: true,
    ips,
    currentHost: host,
    port: PORT,
    suggestedIp: ips.length > 0 ? ips[0].address : 'localhost'
  });
});

// 8. GET /api/qr-data/:seatId - Generate QR code data URL directly from backend
app.get('/api/qr-data/:seatId', async (req, res) => {
  try {
    const seatId = req.params.seatId.toUpperCase();
    const host = req.query.host || req.get('host');
    const protocol = req.protocol;
    const verifyUrl = `${protocol}://${host}/verify/${seatId}`;
    
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });

    res.json({
      success: true,
      seatId,
      verifyUrl,
      qrDataUrl
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 9. GET /api/hardware/status - Compact IoT endpoint for ESP32/Arduino microcontrollers
app.get('/api/hardware/status', (req, res) => {
  const hardwareMap = {};
  let rawLeds = "";

  state.seats.forEach(seat => {
    // 0 = Booked (Yellow), 1 = Confirmed (Green), 2 = Vacant (Red), 3 = Warning (Flashing Orange), 4 = Held (Blue)
    let statusCode = 0;
    let ledColor = "YELLOW";
    let buzzer = 0;

    if (seat.status === 'Confirmed') {
      statusCode = 1;
      ledColor = "GREEN";
    } else if (seat.status === 'Vacant') {
      statusCode = 2;
      ledColor = "RED";
      buzzer = 1;
    } else if (seat.status === 'Warning') {
      statusCode = 3;
      ledColor = "ORANGE_BLINK";
      buzzer = 2; // Warning beep pattern
    } else if (seat.status === 'Held') {
      statusCode = 4;
      ledColor = "BLUE";
    }

    rawLeds += statusCode;
    hardwareMap[seat.id] = {
      statusCode,
      status: seat.status,
      ledColor,
      buzzer,
      warningSecondsRemaining: seat.warningSecondsRemaining || 0,
      pin: seat.pin
    };
  });

  res.json({
    success: true,
    train: state.trainNumber,
    currentStation: STATIONS[state.currentStationIndex].name,
    rawLeds, // e.g. "11112" for fast microcontroller parsing
    seats: hardwareMap
  });
});

// 10. POST /api/hardware/verify - For hardware scanners (ESP32/RFID/NFC/Keypad)
app.post('/api/hardware/verify', (req, res) => {
  const { seatId, rfidTag, pin } = req.body;
  const seat = state.seats.find(s => s.id.toUpperCase() === (seatId || "").toUpperCase());

  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  // If RFID or PIN matches
  if ((pin && String(pin).trim() === seat.pin) || rfidTag) {
    seat.status = "Confirmed";
    seat.verifiedAt = new Date().toLocaleTimeString();
    addLog("HARDWARE", `📟 Seat ${seat.id} verified via Hardware Microcontroller (${rfidTag ? 'RFID: ' + rfidTag : 'Keypad PIN'}).`);
    broadcastState();
    return res.json({ success: true, message: `Seat ${seat.id} verified via hardware!`, seat });
  }

  return res.status(401).json({ success: false, message: "Hardware verification rejected: Invalid credentials." });
});

// 11. POST /api/book-vacant - Passenger portal booking for next station
app.post('/api/book-vacant', (req, res) => {
  const { seatId, passengerName, phone } = req.body;
  const seat = state.seats.find(s => s.id.toUpperCase() === (seatId || "").toUpperCase());

  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  if (seat.status !== 'Vacant') {
    return res.status(400).json({ success: false, message: `Seat ${seat.id} is not vacant. Current status: ${seat.status}` });
  }

  const currentStation = STATIONS[state.currentStationIndex];
  const newName = passengerName ? passengerName.trim() : "Next Station Boarder";
  const newPin = Math.floor(1000 + Math.random() * 9000).toString();
  const newPnr = `DYN-${Math.floor(100000 + Math.random() * 900000)}`;

  seat.status = 'Booked';
  seat.pin = newPin;
  seat.warningSecondsRemaining = 0;
  seat.missedAtStation = null;
  seat.vacantTimestamp = null;
  seat.passenger = {
    name: newName,
    phone: phone || "9876543210",
    pnr: newPnr,
    age: 28,
    gender: "M",
    from: currentStation.name,
    to: "Bengaluru City (SBC)"
  };
  seat.verifiedAt = null;

  addLog("REALLOCATE", `🎫 Dynamic Booking: Vacant Seat ${seat.id} booked by ${newName} at ${currentStation.name} (PNR: ${newPnr}, PIN: ${newPin}).`);

  addNotification(
    newName,
    phone || "9876543210",
    "DYNAMIC_CONFIRMATION",
    `🎫 IRCTC Confirmed: Dynamic Seat ${seat.id} booked from ${currentStation.name} to Bengaluru. PNR: ${newPnr}. Your 4-digit PIN is ${newPin}. Scan seat QR upon boarding!`
  );

  broadcastState();

  res.json({
    success: true,
    message: `Seat ${seat.id} successfully booked! Your 4-digit PIN is ${newPin}.`,
    seat,
    pnr: newPnr,
    pin: newPin
  });
});

// 12. POST /api/tte/noshow - TTE handheld mark absent action
app.post('/api/tte/noshow', (req, res) => {
  const { seatId, reason } = req.body;
  const seat = state.seats.find(s => s.id.toUpperCase() === (seatId || "").toUpperCase());

  if (!seat) {
    return res.status(404).json({ success: false, message: "Seat not found." });
  }

  if (seat.status === 'Confirmed') {
    return res.status(400).json({ success: false, message: "Seat is already confirmed by passenger." });
  }

  const currentStationName = STATIONS[state.currentStationIndex].name;
  seat.status = 'Vacant';
  seat.missedAtStation = currentStationName;
  seat.vacantTimestamp = new Date().toLocaleTimeString();
  seat.history.push({
    action: "TTE_MARKED_ABSENT",
    reason: reason || "Passenger not present at seat",
    timestamp: seat.vacantTimestamp,
    station: currentStationName
  });

  addLog("TTE", `👮 TTE marked Seat ${seat.id} as ABSENT/VACANT at ${currentStationName}. Reason: ${reason || 'No-show'}.`);
  addNotification(
    seat.passenger.name,
    "9876543210",
    "TTE_NO_SHOW",
    `⚠️ IRCTC Notice: TTE verified that Seat ${seat.id} was unoccupied at ${currentStationName}. Seat released for waitlist allocation.`
  );

  broadcastState();

  res.json({ success: true, message: `Seat ${seat.id} marked as Vacant by TTE.`, seat });
});

// ================= FRONTEND PAGE ROUTES =================

// TTE Handheld Terminal: /tte
app.get('/tte', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'tte.html'));
});

// Verification Page: /verify/:seatId
app.get('/verify/:seatId', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'verify.html'));
});

// QR Code Generation Page: /qrs
app.get('/qrs', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'qrs.html'));
});

// Camera QR Scanner Page: /scan
app.get('/scan', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'scan.html'));
});

// Dynamic Seat Booking Portal for Next Station: /book
app.get('/book', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'book.html'));
});

// Admin Dashboard: /
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server on 0.0.0.0 so external devices (mobile phones on Wi-Fi) can connect!
server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIpAddresses();
  console.log(`=======================================================`);
  console.log(`🚆 Dynamic Train Ticket Booking System Server Running!`);
  console.log(`📡 Local Web: http://localhost:${PORT}`);
  ips.forEach(ip => {
    console.log(`📱 Mobile/LAN URL: http://${ip.address}:${PORT}`);
  });
  console.log(`=======================================================`);
});

// Admin Dashboard Client Logic: WebSocket + Fast Polling Sync
let socket = null;
let currentData = null;
let lastKnownStateStr = "";

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  setupWebSocket();
  fetchState();
  // Fast polling fallback (every 1.5 seconds)
  setInterval(fetchState, 1500);
});

// Setup WebSocket connection
function setupWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}`;

  try {
    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      updateConnectionStatus(true);
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "INITIAL_STATE" || payload.type === "STATE_UPDATE") {
          handleNewState(payload.data);
        }
      } catch (err) {
        console.error("Error parsing WS message:", err);
      }
    };

    socket.onclose = () => {
      updateConnectionStatus(false);
      // Reconnect after 3 seconds
      setTimeout(setupWebSocket, 3000);
    };

    socket.onerror = (err) => {
      console.warn("WebSocket error, falling back to HTTP polling:", err);
      updateConnectionStatus(false);
    };
  } catch (e) {
    console.warn("WebSocket initialization failed:", e);
    updateConnectionStatus(false);
  }
}

function updateConnectionStatus(isConnected) {
  const el = document.getElementById("connectionStatus");
  const text = document.getElementById("connectionText");
  if (!el || !text) return;

  if (isConnected) {
    el.className = "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 shadow-sm";
    text.textContent = "Real-Time Sync Active (WS)";
  } else {
    el.className = "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-blue-950/80 text-blue-300 border border-blue-800/60 shadow-sm";
    text.textContent = "Live Sync (Polling Active)";
  }
}

// Fetch State via HTTP API
async function fetchState() {
  try {
    const res = await fetch("/api/seats");
    if (!res.ok) return;
    const data = await res.json();
    if (data.success) {
      handleNewState(data);
    }
  } catch (err) {
    console.error("HTTP poll error:", err);
  }
}

// Handle incoming state update
function handleNewState(data) {
  const stateStr = JSON.stringify({
    seats: data.seats.map(s => ({ 
      id: s.id, 
      status: s.status, 
      v: s.verifiedAt, 
      w: s.warningSecondsRemaining,
      pin: s.pin 
    })),
    station: data.currentStationIndex,
    logsCount: (data.activityLogs || []).length
  });

  if (stateStr === lastKnownStateStr && currentData) {
    return; // No changes
  }

  // Check if a seat changed to Confirmed, Warning, or Vacant to trigger toast
  if (currentData) {
    data.seats.forEach(newSeat => {
      const oldSeat = currentData.seats.find(s => s.id === newSeat.id);
      if (oldSeat && oldSeat.status !== newSeat.status) {
        if (newSeat.status === "Confirmed") {
          showToast(`SEAT TAKEN SUCCESSFULLY: Seat ${newSeat.id} verified by ${newSeat.passenger.name}!`, "success");
          if (typeof playSuccessBeep === "function") playSuccessBeep();
        } else if (newSeat.status === "Warning") {
          showToast(`⚠️ 20s Warning: Seat ${newSeat.id} not verified before departure. Grace period started!`, "warning");
          if (typeof playAlertBuzz === "function") playAlertBuzz();
        } else if (newSeat.status === "Held") {
          showToast(`🚆 1-Station Break Confirmed: Seat ${newSeat.id} held until next stop.`, "info");
        } else if (newSeat.status === "Vacant") {
          showToast(`Seat ${newSeat.id} is now VACANT and available for next station booking!`, "danger");
          if (typeof playAlertBuzz === "function") playAlertBuzz();
        }
      }
    });
  }

  lastKnownStateStr = stateStr;
  currentData = data;

  renderDashboard(data);
}

// Render the Entire Dashboard UI
function renderDashboard(data) {
  // Update Station Badge
  const badge = document.getElementById("currentStationBadge");
  if (badge && data.currentStation) {
    badge.textContent = `${data.currentStation.name} (Stop ${data.currentStationIndex + 1}/${data.totalStations})`;
  }

  // Update Counters
  let booked = 0, confirmed = 0, vacant = 0, warning = 0, held = 0;
  data.seats.forEach(s => {
    if (s.status === "Booked") booked++;
    else if (s.status === "Warning") warning++;
    else if (s.status === "Held") held++;
    else if (s.status === "Confirmed") confirmed++;
    else if (s.status === "Vacant") vacant++;
  });

  const countBookedEl = document.getElementById("countBooked");
  if (countBookedEl) countBookedEl.textContent = booked;
  
  const countConfirmedEl = document.getElementById("countConfirmed");
  if (countConfirmedEl) countConfirmedEl.textContent = confirmed;
  
  const countVacantEl = document.getElementById("countVacant");
  if (countVacantEl) countVacantEl.textContent = vacant;

  const warningPill = document.getElementById("counterWarningPill");
  if (warningPill) {
    if (warning > 0) {
      warningPill.classList.remove("hidden");
      const el = document.getElementById("countWarning");
      if (el) el.textContent = warning;
    } else {
      warningPill.classList.add("hidden");
    }
  }

  const heldPill = document.getElementById("counterHeldPill");
  if (heldPill) {
    if (held > 0) {
      heldPill.classList.remove("hidden");
      const el = document.getElementById("countHeld");
      if (el) el.textContent = held;
    } else {
      heldPill.classList.add("hidden");
    }
  }

  // Update Efficiency Metrics
  const occEl = document.getElementById("metricOccupancy");
  if (occEl) {
    const occ = Math.round(((confirmed) / 5) * 100);
    occEl.textContent = `${occ}%`;
  }

  // Render Station Stepper
  renderStationStepper(data);

  // Render 5 Dummy Seat Cards
  renderSeats(data.seats);

  // Render Audit Activity Log
  renderLogs(data.activityLogs || []);

  // Render Outbound Passenger SMS Notifications
  renderNotifications(data.notifications || []);

  // Re-initialize Lucide icons
  if (window.lucide) {
    lucide.createIcons();
  }
}

// Render Station Route Stepper
function renderStationStepper(data) {
  const container = document.getElementById("stationStepper");
  if (!container || !data.stations) return;

  container.innerHTML = data.stations.map((stn, index) => {
    const isCurrent = index === data.currentStationIndex;
    const isPassed = index < data.currentStationIndex;
    const isUpcoming = index > data.currentStationIndex;

    let badgeClass = "bg-slate-800/80 border-slate-700 text-slate-400";
    let icon = "circle";
    let statusLabel = "Upcoming";

    if (isCurrent) {
      badgeClass = "bg-blue-600/30 border-blue-500 text-blue-200 ring-2 ring-blue-500/50";
      icon = "train";
      statusLabel = "Current Stop";
    } else if (isPassed) {
      badgeClass = "bg-emerald-950/40 border-emerald-700/50 text-emerald-400";
      icon = "check-circle-2";
      statusLabel = "Departed";
    }

    return `
      <div class="p-2.5 rounded-xl border ${badgeClass} flex flex-col justify-between transition-all">
        <div class="flex items-center justify-between text-xs mb-1">
          <span class="font-bold text-slate-300">#${index + 1}</span>
          <span class="text-[10px] px-1.5 py-0.2 rounded font-semibold ${isCurrent ? 'bg-blue-500 text-white' : 'text-slate-400'}">${statusLabel}</span>
        </div>
        <div class="font-bold text-xs truncate text-white">${stn.name.split(' (')[0]}</div>
        <div class="text-[10px] text-slate-400 font-mono">${stn.code}</div>
      </div>
    `;
  }).join("");
}

// Render the 5 Seats (S1 - S5)
function renderSeats(seats) {
  const container = document.getElementById("seatsContainer");
  if (!container) return;

  container.innerHTML = seats.map(seat => {
    let statusBadge = "";
    let borderClass = "";
    let statusIcon = "";
    let statusDesc = "";

    if (seat.status === "Booked") {
      borderClass = "seat-booked ring-1 ring-amber-500/30";
      statusIcon = `<i data-lucide="clock" class="w-3.5 h-3.5 text-amber-400"></i>`;
      statusBadge = `<span class="badge-booked px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">${statusIcon} Booked</span>`;
      statusDesc = "Awaiting passenger boarding verification via QR & PIN";
    } else if (seat.status === "Warning") {
      borderClass = "seat-warning ring-2 ring-orange-500/60 bg-amber-950/20";
      statusIcon = `<i data-lucide="timer" class="w-3.5 h-3.5 text-orange-400 animate-spin"></i>`;
      statusBadge = `<span class="badge-warning px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">${statusIcon} Warning (${seat.warningSecondsRemaining || 20}s)</span>`;
      statusDesc = `Train departed! 20-second grace period active.`;
    } else if (seat.status === "Held") {
      borderClass = "seat-held ring-1 ring-sky-500/40 bg-sky-950/20";
      statusIcon = `<i data-lucide="shield-check" class="w-3.5 h-3.5 text-sky-400"></i>`;
      statusBadge = `<span class="badge-held px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">${statusIcon} Held (1-Stop Break)</span>`;
      statusDesc = `Seat held for ${seat.passenger.name} to board at next station.`;
    } else if (seat.status === "Confirmed") {
      borderClass = "seat-confirmed ring-1 ring-emerald-500/30 bg-emerald-950/20";
      statusIcon = `<i data-lucide="check-check" class="w-3.5 h-3.5 text-emerald-400"></i>`;
      statusBadge = `<span class="badge-confirmed px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">${statusIcon} Confirmed</span>`;
      statusDesc = `Verified at ${seat.verifiedAt || 'recent'}`;
    } else if (seat.status === "Vacant") {
      borderClass = "seat-vacant ring-1 ring-rose-500/30 bg-rose-950/20";
      statusIcon = `<i data-lucide="user-x" class="w-3.5 h-3.5 text-rose-400"></i>`;
      statusBadge = `<span class="badge-vacant px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">${statusIcon} Vacant</span>`;
      statusDesc = `Passenger missed train! Open for next station booking.`;
    }

    return `
      <div class="glass-card p-4 rounded-xl flex flex-col justify-between ${borderClass}">
        <!-- Top Row: Seat ID & Status -->
        <div>
          <div class="flex justify-between items-start mb-2.5">
            <div>
              <div class="text-2xl font-black tracking-tight text-white flex items-center gap-1.5">
                <span>${seat.id}</span>
                <span class="text-xs font-normal text-slate-400 px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700">${seat.seatType}</span>
              </div>
              <div class="text-[11px] text-slate-400">Coach ${seat.coach}</div>
            </div>
            ${statusBadge}
          </div>

          <!-- Passenger Info -->
          <div class="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800/80 mb-3 space-y-1">
            <div class="text-xs font-bold text-slate-200 truncate flex items-center gap-1">
              <i data-lucide="user" class="w-3 h-3 text-slate-400"></i>
              <span>${seat.passenger.name}</span>
            </div>
            <div class="text-[11px] text-slate-400 font-mono flex justify-between">
              <span>PNR: ${seat.passenger.pnr}</span>
              <span>Age: ${seat.passenger.age}</span>
            </div>
            <div class="text-[10px] text-slate-400 truncate">
              Route: ${seat.passenger.from.split(' ')[0]} ➔ ${seat.passenger.to.split(' ')[0]}
            </div>
          </div>

          <!-- REQUIRED FEATURE: Assigned 4-digit PIN for demo testing -->
          <div class="mb-3 p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
            <div class="text-[11px] text-slate-400 flex items-center gap-1">
              <i data-lucide="key-round" class="w-3.5 h-3.5 text-indigo-400"></i>
              <span>Demo Ticket PIN:</span>
            </div>
            <span class="font-mono text-base font-extrabold text-indigo-300 tracking-widest bg-indigo-950/70 px-2.5 py-0.5 rounded border border-indigo-700/60 shadow-inner">
              ${seat.pin}
            </span>
          </div>

          <div class="text-[11px] text-slate-400 mb-3 italic leading-tight">
            ${statusDesc}
          </div>
        </div>

        <!-- Action Buttons per Seat -->
        <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
          ${seat.status === 'Booked' ? `
            <div class="flex gap-1.5">
              <button onclick="quickVerify('${seat.id}', '${seat.pin}')" class="flex-1 text-xs py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition flex items-center justify-center gap-1 shadow-sm">
                <i data-lucide="check" class="w-3 h-3"></i>
                <span>Simulate Verify</span>
              </button>
              <a href="/verify/${seat.id}" target="_blank" class="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center justify-center border border-slate-700" title="Open Mobile Verification UI">
                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              </a>
            </div>
          ` : ''}

          ${seat.status === 'Warning' ? `
            <div class="space-y-1.5">
              <div class="flex gap-1">
                <button onclick="submitDecisionAdmin('${seat.id}', 'next_station')" class="flex-1 text-[11px] py-1.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition flex items-center justify-center gap-1" title="Accept: Board at Next Station">
                  <i data-lucide="check" class="w-3 h-3"></i>
                  <span>Board Next Stop</span>
                </button>
                <button onclick="submitDecisionAdmin('${seat.id}', 'cancel')" class="flex-1 text-[11px] py-1.5 px-2 bg-rose-800 hover:bg-rose-700 text-rose-100 font-bold rounded-lg transition flex items-center justify-center gap-1" title="Decline: Release Seat Now">
                  <i data-lucide="x" class="w-3 h-3"></i>
                  <span>Release Seat</span>
                </button>
              </div>
              <a href="/verify/${seat.id}" target="_blank" class="w-full text-[11px] py-1 px-2 bg-amber-950/80 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 rounded-lg flex items-center justify-center gap-1">
                <i data-lucide="smartphone" class="w-3 h-3"></i>
                <span>Open Mobile 20s Grace UI</span>
              </a>
            </div>
          ` : ''}

          ${seat.status === 'Held' ? `
            <div class="flex gap-1.5">
              <button onclick="quickVerify('${seat.id}', '${seat.pin}')" class="flex-1 text-xs py-1.5 px-2 bg-sky-600 hover:bg-sky-500 text-white font-medium rounded-lg transition flex items-center justify-center gap-1 shadow-sm">
                <i data-lucide="check" class="w-3 h-3"></i>
                <span>Verify Boarding</span>
              </button>
              <a href="/verify/${seat.id}" target="_blank" class="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center justify-center border border-slate-700" title="Open Mobile Verification UI">
                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              </a>
            </div>
          ` : ''}

          ${seat.status === 'Confirmed' ? `
            <div class="text-xs text-center py-1.5 text-emerald-300 font-bold flex items-center justify-center gap-1 bg-emerald-950/50 rounded-lg border border-emerald-800/50">
              <i data-lucide="shield-check" class="w-3.5 h-3.5 text-emerald-400"></i>
              <span>SEAT TAKEN SUCCESSFULLY</span>
            </div>
          ` : ''}

          ${seat.status === 'Vacant' ? `
            <div class="space-y-1">
              <button onclick="openBookModal('${seat.id}')" class="w-full text-xs py-2 px-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold rounded-lg transition flex items-center justify-center gap-1.5 shadow-md">
                <i data-lucide="ticket" class="w-3.5 h-3.5"></i>
                <span>Book Leftover Seat</span>
              </button>
              <a href="/book" target="_blank" class="w-full text-[10px] text-center text-purple-300 hover:text-purple-200 block py-0.5">
                Open Passenger Booking Portal ➔
              </a>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }).join("");
}

// Render Audit Activity Log
function renderLogs(logs) {
  const container = document.getElementById("activityLog");
  if (!container) return;

  if (logs.length === 0) {
    container.innerHTML = `<div class="text-slate-500 italic">No activity yet.</div>`;
    return;
  }

  // Reverse so newest is at the top
  const reversedLogs = [...logs].reverse();

  container.innerHTML = reversedLogs.map(log => {
    let color = "text-slate-300";
    let icon = "info";

    if (log.type === "VERIFICATION") {
      color = "text-emerald-300";
      icon = "check-circle";
    } else if (log.type === "DEPARTURE") {
      color = "text-amber-300";
      icon = "send";
    } else if (log.type === "SECURITY") {
      color = "text-rose-400";
      icon = "alert-triangle";
    } else if (log.type === "RESET") {
      color = "text-blue-300";
      icon = "rotate-ccw";
    } else if (log.type === "REALLOCATE") {
      color = "text-purple-300";
      icon = "user-plus";
    }

    return `
      <div class="flex items-start gap-2 py-1 border-b border-slate-800/50">
        <span class="text-slate-500 text-[10px] shrink-0 pt-0.5">[${log.timestamp}]</span>
        <span class="${color} flex-1 leading-snug">${log.message}</span>
      </div>
    `;
  }).join("");
}

// ACTION: Simulate Station Departure (POST /api/depart)
async function simulateDeparture() {
  const btn = document.getElementById("btnDepart");
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> <span>Processing Departure...</span>`;
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch("/api/depart", {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });

    const data = await res.json();
    if (data.success) {
      if (typeof playTrainWhistle === "function") playTrainWhistle();
      showToast(data.message, data.vacantCount > 0 ? "warning" : "info");
      fetchState();
    } else {
      showToast(data.message || "Failed to simulate departure", "danger");
    }
  } catch (err) {
    showToast("Network error executing departure simulation", "danger");
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
    if (window.lucide) lucide.createIcons();
  }
}

// ACTION: Reset System (POST /api/reset)
async function resetSystem() {
  if (!confirm("Reset all 5 seats back to 'Booked' and restart the route from Chennai Central?")) {
    return;
  }

  const btn = document.getElementById("btnReset");
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> <span>Resetting...</span>`;
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch("/api/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });

    const data = await res.json();
    if (data.success) {
      showToast("System reset! All 5 seats are now Booked.", "info");
      fetchState();
    }
  } catch (err) {
    showToast("Failed to reset system", "danger");
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
    if (window.lucide) lucide.createIcons();
  }
}

// ACTION: Quick Verify for Testing from Admin Page
async function quickVerify(seatId, pin) {
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, pin })
    });

    const data = await res.json();
    if (data.success) {
      showToast(data.message, "success");
      fetchState();
    } else {
      showToast(data.message, "danger");
    }
  } catch (err) {
    showToast("Error verifying seat", "danger");
  }
}

// ACTION: Re-allocate / Book a Vacant seat (opens clean modal)
let currentModalSeatId = null;

function reallocateSeat(seatId) {
  openBookModal(seatId);
}

function openBookModal(seatId) {
  currentModalSeatId = seatId;
  const modal = document.getElementById("adminBookModal");
  if (!modal) return;

  const targetSeatElem = document.getElementById("modalTargetSeatId");
  if (targetSeatElem) targetSeatElem.textContent = seatId;

  const stationElem = document.getElementById("modalBoardingStation");
  if (stationElem && currentData && currentData.currentStation) {
    stationElem.value = currentData.currentStation.name;
  }

  const nameInput = document.getElementById("modalPassengerName");
  if (nameInput) {
    nameInput.value = "Ramesh Kumar (Waitlist #1)";
  }

  modal.classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
}

function closeBookModal() {
  const modal = document.getElementById("adminBookModal");
  if (modal) modal.classList.add("hidden");
}

function setPresetName(name) {
  const nameInput = document.getElementById("modalPassengerName");
  if (nameInput) nameInput.value = name;
}

async function submitAdminBooking(event) {
  event.preventDefault();
  if (!currentModalSeatId) return;

  const nameInput = document.getElementById("modalPassengerName");
  const phoneInput = document.getElementById("modalPassengerPhone");
  const passengerName = nameInput ? nameInput.value.trim() : "Waitlist Passenger";
  const phone = phoneInput ? phoneInput.value.trim() : "9876543210";

  try {
    const res = await fetch("/api/book-vacant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId: currentModalSeatId, passengerName, phone })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      closeBookModal();
      showToast(`Leftover Seat ${currentModalSeatId} booked for ${passengerName}! PIN: ${data.pin}`, "success");
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      fetchState();
    } else {
      showToast(data.message || "Failed to book seat", "danger");
    }
  } catch (err) {
    showToast("Network error booking seat", "danger");
  }
}

async function submitDecisionAdmin(seatId, decision) {
  try {
    const res = await fetch("/api/seat/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, decision })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message, decision === 'next_station' ? "info" : "warning");
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      fetchState();
    } else {
      showToast(data.message || "Failed to submit decision", "danger");
    }
  } catch (err) {
    showToast("Network error submitting decision", "danger");
  }
}

// Show Toast Message
function showToast(message, type = "info") {
  const toast = document.getElementById("toast");
  const text = document.getElementById("toastMessage");
  const icon = document.getElementById("toastIcon");

  if (!toast || !text) return;

  text.textContent = message;

  if (type === "success") {
    icon.innerHTML = `<span class="w-3 h-3 rounded-full bg-emerald-400 inline-block shadow-sm"></span>`;
    toast.className = "fixed bottom-5 right-5 z-50 transform transition-all duration-300 translate-y-0 opacity-100";
  } else if (type === "danger") {
    icon.innerHTML = `<span class="w-3 h-3 rounded-full bg-rose-400 inline-block shadow-sm"></span>`;
    toast.className = "fixed bottom-5 right-5 z-50 transform transition-all duration-300 translate-y-0 opacity-100";
  } else if (type === "warning") {
    icon.innerHTML = `<span class="w-3 h-3 rounded-full bg-amber-400 inline-block shadow-sm"></span>`;
    toast.className = "fixed bottom-5 right-5 z-50 transform transition-all duration-300 translate-y-0 opacity-100";
  } else {
    icon.innerHTML = `<span class="w-3 h-3 rounded-full bg-blue-400 inline-block shadow-sm"></span>`;
    toast.className = "fixed bottom-5 right-5 z-50 transform transition-all duration-300 translate-y-0 opacity-100";
  }

  setTimeout(() => {
    toast.className = "fixed bottom-5 right-5 z-50 transform transition-all duration-300 translate-y-24 opacity-0 pointer-events-none";
  }, 4000);
}

// Audio Toggle Handler
function handleToggleAudio() {
  if (typeof toggleAudio === "function") {
    const enabled = toggleAudio();
    const icon = document.getElementById("soundIcon");
    const text = document.getElementById("soundText");
    if (enabled) {
      if (icon) icon.className = "w-4 h-4 text-emerald-400";
      if (text) text.textContent = "Audio ON";
      showToast("Sound effects enabled", "info");
      if (typeof playStationChime === "function") playStationChime();
    } else {
      if (icon) icon.className = "w-4 h-4 text-slate-500";
      if (text) text.textContent = "Muted";
      showToast("Sound effects muted", "info");
    }
    if (window.lucide) lucide.createIcons();
  }
}

// Station Halt Countdown Timer (Auto Departure)
let haltTimerId = null;
let haltSecondsRemaining = 30;

function toggleHaltTimer() {
  const text = document.getElementById("countdownText");
  const btn = document.getElementById("btnCountdown");

  if (haltTimerId) {
    // Stop running timer
    clearInterval(haltTimerId);
    haltTimerId = null;
    haltSecondsRemaining = 30;
    if (text) text.textContent = "Auto Halt: 30s";
    btn.className = "btn-secondary text-xs sm:text-sm py-2 px-3.5 bg-slate-800 hover:bg-slate-700 border-slate-700 flex items-center gap-1.5";
    showToast("Station countdown cancelled", "info");
    return;
  }

  // Start 30-second countdown
  haltSecondsRemaining = 30;
  if (typeof playStationChime === "function") playStationChime();
  showToast("Station departure halt countdown started: 30 seconds!", "warning");
  btn.className = "btn-secondary text-xs sm:text-sm py-2 px-3.5 bg-amber-950/80 border-amber-600 text-amber-300 flex items-center gap-1.5 ring-2 ring-amber-500/50 animate-pulse";

  haltTimerId = setInterval(() => {
    haltSecondsRemaining--;
    if (text) text.textContent = `Departing in ${haltSecondsRemaining}s`;

    if (haltSecondsRemaining <= 5 && haltSecondsRemaining > 0) {
      if (typeof playAlertBuzz === "function") playAlertBuzz();
    }

    if (haltSecondsRemaining <= 0) {
      clearInterval(haltTimerId);
      haltTimerId = null;
      if (text) text.textContent = "Auto Halt: 30s";
      btn.className = "btn-secondary text-xs sm:text-sm py-2 px-3.5 bg-slate-800 hover:bg-slate-700 border-slate-700 flex items-center gap-1.5";
      simulateDeparture();
    }
  }, 1000);
}

// Render Outbound Passenger SMS Alerts
function renderNotifications(notifs) {
  const container = document.getElementById("smsFeed");
  if (!container) return;

  if (notifs.length === 0) {
    container.innerHTML = `<div class="text-slate-500 italic p-2">No outbound SMS notifications dispatched yet.</div>`;
    return;
  }

  const reversed = [...notifs].reverse();

  container.innerHTML = reversed.map(n => {
    let badgeClass = "bg-blue-900/50 text-blue-300 border-blue-700/50";
    let icon = "message-circle";

    if (n.type === "MISSED_BOARDING" || n.type === "TTE_NO_SHOW") {
      badgeClass = "bg-rose-950/70 text-rose-300 border-rose-800/60";
      icon = "alert-octagon";
    } else if (n.type === "DYNAMIC_CONFIRMATION") {
      badgeClass = "bg-purple-950/70 text-purple-300 border-purple-800/60";
      icon = "ticket";
    } else if (n.type === "BOARDING_VERIFIED") {
      badgeClass = "bg-emerald-950/70 text-emerald-300 border-emerald-800/60";
      icon = "check-check";
    }

    return `
      <div class="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/90 space-y-1.5 shadow-sm">
        <div class="flex justify-between items-center text-[10px]">
          <span class="px-2 py-0.5 rounded font-bold border ${badgeClass} flex items-center gap-1">
            <i data-lucide="${icon}" class="w-3 h-3"></i>
            <span>SMS TO: ${n.to}</span>
          </span>
          <span class="text-slate-500 font-mono">[${n.timestamp}]</span>
        </div>
        <p class="text-[11px] text-slate-300 leading-snug pl-1 font-sans">
          ${n.message}
        </p>
      </div>
    `;
  }).join("");
}

// 🎬 Automated 15-Second Guided Demo Runner
let isDemoRunning = false;

async function runGuidedDemo() {
  if (isDemoRunning) return;
  isDemoRunning = true;

  const btn = document.getElementById("btnGuidedDemo");
  const origHtml = btn.innerHTML;
  btn.disabled = true;

  function updateDemoStatus(phase, text) {
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-amber-300"></i> <span>[Phase ${phase}/5] ${text}</span>`;
    showToast(`🎬 Demo Phase ${phase}: ${text}`, "info");
    if (window.lucide) lucide.createIcons();
  }

  try {
    // Phase 1: Clean System Reset
    updateDemoStatus(1, "Resetting train manifest at Chennai Central...");
    if (typeof playStationChime === "function") playStationChime();
    await fetch("/api/reset", { method: "POST" });
    await fetchState();
    await sleep(2500);

    // Phase 2: Verify Seats S1, S2, S3, S4 (Passengers board with 4-digit PINs)
    updateDemoStatus(2, "Passengers boarding & scanning Seats S1, S2, S3, S4...");
    const demoSeats = [
      { id: "S1", pin: "1111" },
      { id: "S2", pin: "2222" },
      { id: "S3", pin: "3333" },
      { id: "S4", pin: "4444" }
    ];

    for (const s of demoSeats) {
      await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s)
      });
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      await fetchState();
      await sleep(800);
    }
    await sleep(1500);

    // Phase 3: Seat S5 is left unverified (Passenger missed train!)
    updateDemoStatus(3, "Notice: Seat S5 remains unverified (Passenger missed train)");
    showToast("⚠️ Seat S5 has not been scanned. Passenger missed Chennai boarding!", "warning");
    if (typeof playAlertBuzz === "function") playAlertBuzz();
    await sleep(2500);

    // Phase 4: Station Departure
    updateDemoStatus(4, "Train departs Chennai Central -> S5 marked VACANT!");
    if (typeof playTrainWhistle === "function") playTrainWhistle();
    await fetch("/api/depart", { method: "POST" });
    await fetchState();
    await sleep(2500);

    // Phase 5: Dynamic Re-allocation for Waitlist Passenger at Arakkonam
    updateDemoStatus(5, "Waitlist passenger books vacant Seat S5 at Arakkonam...");
    const bookRes = await fetch("/api/book-vacant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seatId: "S5",
        passengerName: "Pooja Nair",
        phone: "9840998877"
      })
    });
    const bookData = await bookRes.json();
    await fetchState();
    await sleep(2000);

    // Verify Pooja on S5 with her new PIN
    if (bookData.success && bookData.pin) {
      showToast(`Pooja Nair boards at Arakkonam & verifies S5 with PIN ${bookData.pin}!`, "success");
      await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId: "S5", pin: bookData.pin })
      });
      if (typeof playSuccessBeep === "function") playSuccessBeep();
      await fetchState();
    }

    // Complete!
    if (typeof playStationChime === "function") playStationChime();
    showToast("🎉 Guided Demo Complete! 100% Coach Occupancy Achieved!", "success");
    await sleep(2000);

  } catch (err) {
    console.error("Demo error:", err);
    showToast("Error during automated demo", "danger");
  } finally {
    isDemoRunning = false;
    btn.disabled = false;
    btn.innerHTML = origHtml;
    if (window.lucide) lucide.createIcons();
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}



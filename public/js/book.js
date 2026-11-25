// Passenger Next-Station Dynamic Booking Portal Script
let currentStationData = null;

document.addEventListener("DOMContentLoaded", () => {
  loadVacantSeats();
  setInterval(loadVacantSeats, 2000);
});

async function loadVacantSeats() {
  try {
    const res = await fetch("/api/seats");
    if (!res.ok) return;
    const data = await res.json();
    if (!data.success) return;

    currentStationData = data.currentStation;
    const stationElem = document.getElementById("currentStationName");
    if (stationElem && currentStationData) {
      stationElem.textContent = `${currentStationData.name}`;
    }

    const vacantSeats = data.seats.filter(s => s.status === "Vacant");
    renderVacantSeats(vacantSeats);
  } catch (err) {
    console.error("Error fetching vacant seats:", err);
  }
}

function renderVacantSeats(seats) {
  const container = document.getElementById("vacantSeatsContainer");
  const badge = document.getElementById("vacantCountBadge");
  if (!container || !badge) return;

  badge.textContent = `${seats.length} Seat(s) Available`;

  if (seats.length === 0) {
    container.innerHTML = `
      <div class="glass-panel p-8 text-center bg-slate-900/60 rounded-2xl border border-slate-800 space-y-3">
        <div class="w-14 h-14 bg-slate-800/80 rounded-full flex items-center justify-center mx-auto text-slate-500">
          <i data-lucide="armchair" class="w-7 h-7"></i>
        </div>
        <h4 class="text-base font-bold text-slate-300">No Vacant Seats at This Moment</h4>
        <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          All seats on Train #12607 are currently occupied or awaiting passenger check-in.
          As soon as the train departs the next station and a passenger fails to verify, their seat will automatically appear here for booking!
        </p>
        <a href="/" class="inline-block mt-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition">
          Go to Admin Dashboard to Simulate Missed Departure
        </a>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  container.innerHTML = seats.map(seat => `
    <div class="glass-card p-5 rounded-2xl border border-rose-500/40 bg-slate-900/90 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5">
      
      <!-- Seat Details -->
      <div class="space-y-2">
        <div class="flex items-center gap-2.5">
          <span class="text-2xl font-black text-white">${seat.id}</span>
          <span class="px-2 py-0.5 rounded text-xs font-semibold bg-blue-900/50 text-blue-300 border border-blue-700/50">Coach ${seat.coach}</span>
          <span class="px-2 py-0.5 rounded text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700">${seat.seatType}</span>
          <span class="badge-vacant px-2 py-0.5 rounded-full text-xs font-bold">🔴 Missed Train Seat</span>
        </div>

        <p class="text-xs text-slate-400 leading-snug">
          Originally reserved by ${seat.passenger ? seat.passenger.name : 'Passenger'}. 
          Passenger failed to verify boarding before departure. Seat released for passengers at <strong class="text-white">${currentStationData ? currentStationData.name : 'the current station'}</strong>!
        </p>
      </div>

      <!-- Quick Booking Form -->
      <div class="w-full md:w-80 bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
        <div class="text-xs font-bold text-slate-300 flex items-center gap-1.5">
          <i data-lucide="user-plus" class="w-3.5 h-3.5 text-purple-400"></i>
          <span>Instant Booking for Seat ${seat.id}</span>
        </div>

        <div class="space-y-2">
          <input 
            type="text" 
            id="name-${seat.id}" 
            placeholder="Your Full Name (e.g. Ramesh Kumar)" 
            value="Ramesh Kumar"
            class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
          >
          <input 
            type="tel" 
            id="phone-${seat.id}" 
            placeholder="Mobile Number" 
            value="9876543210"
            class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
          >
        </div>

        <button 
          onclick="bookVacantSeat('${seat.id}')" 
          class="w-full py-2.5 px-3 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md"
        >
          <i data-lucide="ticket" class="w-3.5 h-3.5"></i>
          <span>Instant Book Leftover Seat</span>
        </button>
      </div>

    </div>
  `).join("");

  if (window.lucide) lucide.createIcons();
}

async function bookVacantSeat(seatId) {
  const nameInput = document.getElementById(`name-${seatId}`);
  const phoneInput = document.getElementById(`phone-${seatId}`);
  const passengerName = nameInput ? nameInput.value.trim() : "";
  const phone = phoneInput ? phoneInput.value.trim() : "";

  if (!passengerName) {
    alert("Please enter your name to book this vacant seat.");
    if (nameInput) nameInput.focus();
    return;
  }

  try {
    const res = await fetch("/api/book-vacant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, passengerName, phone })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      showModal(data.seat.id, data.seat.passenger.name, data.pnr, data.pin);
      loadVacantSeats();
    } else {
      alert(data.message || "Could not book seat.");
    }
  } catch (err) {
    alert("Network error booking seat.");
  }
}

function showModal(seatId, passengerName, pnr, pin) {
  const modal = document.getElementById("bookingModal");
  document.getElementById("modalSeatId").textContent = `${seatId} (Coach B1)`;
  document.getElementById("modalPassengerName").textContent = passengerName;
  document.getElementById("modalPnr").textContent = pnr;
  document.getElementById("modalPin").textContent = pin;
  document.getElementById("modalVerifyLink").href = `/verify/${seatId}`;

  modal.classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
}

function closeModal() {
  document.getElementById("bookingModal").classList.add("hidden");
}

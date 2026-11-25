// TTE Handheld Terminal Client Logic
document.addEventListener("DOMContentLoaded", () => {
  loadTteManifest();
  setInterval(loadTteManifest, 1500);
});

async function loadTteManifest() {
  try {
    const res = await fetch("/api/seats");
    if (!res.ok) return;
    const data = await res.json();
    if (!data.success) return;

    // Update Station
    const stn = document.getElementById("currentStationText");
    if (stn && data.currentStation) {
      stn.textContent = data.currentStation.name;
    }

    // Update Counters
    let confirmed = 0, booked = 0, vacant = 0;
    data.seats.forEach(s => {
      if (s.status === "Confirmed") confirmed++;
      else if (s.status === "Booked") booked++;
      else if (s.status === "Vacant") vacant++;
    });

    document.getElementById("tteCountConfirmed").textContent = confirmed;
    document.getElementById("tteCountBooked").textContent = booked;
    document.getElementById("tteCountVacant").textContent = vacant;

    renderTteSeats(data.seats);
  } catch (err) {
    console.error("Error loading TTE manifest:", err);
  }
}

function renderTteSeats(seats) {
  const container = document.getElementById("tteSeatList");
  if (!container) return;

  container.innerHTML = seats.map(seat => {
    let statusClass = "border-amber-500/40 bg-amber-950/10";
    let statusPill = `<span class="badge-booked px-2 py-0.5 rounded text-[10px] font-bold">Unchecked</span>`;

    if (seat.status === "Confirmed") {
      statusClass = "border-emerald-500/40 bg-emerald-950/10";
      statusPill = `<span class="badge-confirmed px-2 py-0.5 rounded text-[10px] font-bold">Verified ✓</span>`;
    } else if (seat.status === "Vacant") {
      statusClass = "border-rose-500/40 bg-rose-950/10";
      statusPill = `<span class="badge-vacant px-2 py-0.5 rounded text-[10px] font-bold">Vacant</span>`;
    }

    return `
      <div class="glass-card p-3 rounded-xl border ${statusClass} flex flex-col justify-between space-y-2">
        <div class="flex justify-between items-start">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-base font-black text-white">${seat.id}</span>
              <span class="text-[10px] text-slate-400">Coach ${seat.coach} (${seat.seatType})</span>
            </div>
            <div class="text-xs font-bold text-slate-200 mt-0.5">${seat.passenger.name}</div>
            <div class="text-[10px] text-slate-400 font-mono">PNR: ${seat.passenger.pnr}</div>
          </div>
          <div>${statusPill}</div>
        </div>

        <div class="flex justify-between items-center text-[10px] pt-1.5 border-t border-slate-800 text-slate-400">
          <span>Pass PIN: <strong class="text-indigo-300 font-mono">${seat.pin}</strong></span>
          <span>${seat.verifiedAt ? 'Verified: ' + seat.verifiedAt : 'Pending Scan'}</span>
        </div>

        <!-- TTE Action Buttons -->
        ${seat.status === 'Booked' ? `
          <div class="flex gap-1.5 pt-1">
            <button onclick="markNoShow('${seat.id}')" class="flex-1 py-1.5 px-2 bg-rose-900/60 hover:bg-rose-800 text-rose-200 font-bold text-[11px] rounded-lg border border-rose-700/50 transition">
              Mark Absent (No-Show)
            </button>
            <button onclick="tteManualVerify('${seat.id}', '${seat.pin}')" class="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg transition">
              Verify
            </button>
          </div>
        ` : ''}

        ${seat.status === 'Confirmed' ? `
          <div class="text-[10px] text-emerald-400 font-semibold bg-emerald-950/40 py-1 text-center rounded border border-emerald-800/40">
            Passenger verified via 2FA PIN
          </div>
        ` : ''}

        ${seat.status === 'Vacant' ? `
          <div class="text-[10px] text-rose-400 font-semibold bg-rose-950/40 py-1 text-center rounded border border-rose-800/40">
            Seat open for next station allocation
          </div>
        ` : ''}
      </div>
    `;
  }).join("");

  if (window.lucide) lucide.createIcons();
}

async function markNoShow(seatId) {
  if (!confirm(`Confirm passenger for Seat ${seatId} is absent from berth? Seat will be released for reallocation.`)) {
    return;
  }

  try {
    const res = await fetch("/api/tte/noshow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, reason: "Passenger absent during TTE berth inspection" })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      alert(`Seat ${seatId} marked vacant and released for waitlist!`);
      loadTteManifest();
    } else {
      alert(data.message || "Failed to mark absent.");
    }
  } catch (err) {
    alert("Network error updating seat status.");
  }
}

async function tteManualVerify(seatId, pin) {
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seatId, pin })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      loadTteManifest();
    } else {
      alert(data.message || "Failed to verify seat.");
    }
  } catch (err) {
    alert("Network error.");
  }
}

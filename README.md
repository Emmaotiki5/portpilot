# PortPilot

A fast, dark Fluent Windows desktop app for inspecting and managing active localhost ports and processes.

## Features

- **Live Port Scanner** — Lists all active TCP listening ports with process name, PID, local address, memory usage, and executable path.
- **Smart Categorization** — Automatically tags **Dev / Web**, **Database**, **System**, and **App** ports.
- **Quick Actions** — Open HTTP ports in your browser, copy `http://localhost:<port>` to clipboard, or terminate processes with one click (with safety guards for system PIDs).
- **Live Filter & Auto-Refresh** — Filter by port, process name, PID, or category, and enable 3s / 5s / 10s auto-refresh.
- **Process Details Drawer** — Inspect full executable path, local binding address, and memory usage.

## Getting Started

```powershell
git clone https://github.com/Emmaotiki5/portpilot.git
cd portpilot
npm install
npm start
```

> **Note:** Stopping elevated or system processes may require running PortPilot as **Administrator**.

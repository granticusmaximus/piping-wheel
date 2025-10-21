# Piping Wheel App

**Piping Wheel** is an interactive web application built for mechanical engineers to simulate and view the rotating reference “piping wheel” tool used for determining pipe classes and specifications. It digitally replicates the physical wheel’s behavior — smooth rotation, zoom, and flipping between two reference sides (150 LB and 300 LB).

---

## 🎯 Purpose

The app allows engineers to interact with a fully digital version of the physical “piping wheel,” making it easier to reference specifications directly from a touchscreen device or browser. Users can:
- Spin the outer wheel smoothly with mouse or touch gestures
- Zoom in/out for better readability
- Lock orientation (portrait or landscape)
- Flip between sides (150 and 300)
- Maintain readable upright text as the wheel spins
- View current angle, zoom, and position from the status panel

---

## 🗂️ Project Structure

```
piping-wheel/
│
├── public/
│   ├── assets/
│   │   ├── 150/   # contains the 36-frame image sequence for 150 LB side
│   │   └── 300/   # contains the 36-frame image sequence for 300 LB side
│   ├── favicon.svg
│   └── index.html
│
├── src/
│   ├── components/
│   │   └── Wheel.tsx     # main interactive wheel component
│   ├── App.tsx           # centered app container
│   ├── main.tsx          # app entrypoint
│   └── ...
│
├── docker-compose.yml    # Nginx hosting setup for deployment
├── nginx.conf            # SPA routing and cache settings
├── package.json
└── tsconfig.json
```

---

## 🖼️ Image Sources

- The **active app images** (JPGs) are stored inside `public/assets/150` and `public/assets/300`.
- The **original TIFF files and reference artwork** are excluded from Git (to avoid large file sizes) and kept externally.
  - They are referenced only during asset preparation and stored offline.
  - `.gitignore` excludes all `.tif`, `.tiff`, and ZIPs for this reason.

---

## 🚀 Hosting & Deployment

The app is self-hosted at **[https://wheel.gwsapp.net](https://wheel.gwsapp.net)**  
under Grant Watson’s Cloudflare Tunnel setup (`d334b627-0f1d-4e28-81c1-894ab3905f16`).

- Runs locally on port **3011**
- Served via **Nginx (Docker container)**
- Tunnel mapping:
  ```
  - hostname: wheel.gwsapp.net
    service: http://localhost:3011
  ```

To start locally:
```bash
npm ci
npm run dev
```

To build and run with Docker:
```bash
npm run build
docker compose up -d
```

---

## ⚙️ Tech Stack

- **React 18 + TypeScript + Vite** for the frontend
- **@use-gesture/react** and **react-spring** for rotation and zoom physics
- **Tailwind CSS** for responsive UI
- **Nginx (Alpine)** to serve the SPA build
- **Docker Compose** for container orchestration
- **Cloudflare Tunnel** for secure external access

---

## 🧭 Roadmap

- Improve inertia-based spin (flick to rotate with momentum)
- Add smoother multi-touch pinch behavior on mobile
- Optimize assets to **WebP** for smaller repo footprint
- Add selectable label overlay (show current pipe details)
- Implement persistent user settings (last viewed side, zoom, orientation)

---

## 👨‍💻 Author

Developed and maintained by **Grant Watson**  
[https://gwsapp.net](https://gwsapp.net)

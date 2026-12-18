"use client";

import { useEffect, useRef, useState } from "react";
import type { OfficeSetting } from "@/lib/geofence";
import type { Fitur } from "@/lib/settings";

type Props = { initial: OfficeSetting & { fitur: Fitur } };

function Toggle({
  label,
  deskripsi,
  on,
  onChange,
}: {
  label: string;
  deskripsi: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-sm text-ink3">{deskripsi}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition ${
          on ? "bg-accent" : "bg-line2"
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
            on ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function PengaturanForm({ initial }: Props) {
  const [lat, setLat] = useState<number | null>(initial.lat);
  const [lng, setLng] = useState<number | null>(initial.lng);
  const [radius, setRadius] = useState(String(initial.radius || 100));
  const [kamera, setKamera] = useState(initial.fitur.kamera);
  const [gps, setGps] = useState(initial.fitur.gps);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const posRef = useRef({ lat, lng, radius });

  useEffect(() => {
    posRef.current = { lat, lng, radius };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current || mapRef.current) return;

      const start: [number, number] =
        posRef.current.lat !== null && posRef.current.lng !== null
          ? [posRef.current.lat, posRef.current.lng]
          : [-6.2, 106.816666];

      const map = L.map(containerRef.current).setView(start, 15);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);

      L.Icon.Default.mergeOptions({
        iconUrl: "/leaflet/marker-icon.png",
        iconRetinaUrl: "/leaflet/marker-icon-2x.png",
        shadowUrl: "/leaflet/marker-shadow.png",
      });

      const updateMarker = (ll: L.LatLng) => {
        if (markerRef.current) {
          markerRef.current.setLatLng(ll);
        } else {
          markerRef.current = L.marker(ll).addTo(map);
        }
      };

      const updateCircle = (ll: L.LatLng, r: number) => {
        if (circleRef.current) {
          circleRef.current.setLatLng(ll);
          circleRef.current.setRadius(r);
        } else {
          circleRef.current = L.circle(ll, {
            radius: r,
            color: "#10b981",
            weight: 2,
            fillColor: "#10b981",
            fillOpacity: 0.15,
          }).addTo(map);
        }
      };

      if (posRef.current.lat !== null && posRef.current.lng !== null) {
        const ll = L.latLng(posRef.current.lat, posRef.current.lng);
        updateMarker(ll);
        updateCircle(ll, Number(posRef.current.radius) || 100);
      }

      map.on("click", (e: L.LeafletMouseEvent) => {
        setLat(Number(e.latlng.lat.toFixed(6)));
        setLng(Number(e.latlng.lng.toFixed(6)));
        updateMarker(e.latlng);
        updateCircle(e.latlng, Number(posRef.current.radius) || 100);
      });

      mapRef.current = map;
    })().catch(() => {});
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      circleRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      if (circleRef.current) {
        map.removeLayer(circleRef.current);
        circleRef.current = null;
      }
      return;
    }
    (async () => {
      const L = (await import("leaflet")).default;
      const ll = L.latLng(lat, lng);
      if (markerRef.current) {
        markerRef.current.setLatLng(ll);
      } else {
        markerRef.current = L.marker(ll).addTo(map);
      }
      if (circleRef.current) {
        circleRef.current.setLatLng(ll);
        circleRef.current.setRadius(Number(radius) || 100);
      } else {
        circleRef.current = L.circle(ll, {
          radius: Number(radius) || 100,
          color: "#10b981",
          weight: 2,
          fillColor: "#10b981",
          fillOpacity: 0.15,
        }).addTo(map);
      }
      if (!map.getBounds().contains(ll)) map.panTo(ll);
    })();
  }, [lat, lng, radius]);

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/admin/pengaturan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat,
          lng,
          radius: Number(radius),
          fitur: { kamera, gps },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan.");
      setOk("Pengaturan tersimpan.");
      if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
        mapRef.current?.panTo([lat, lng]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  const terkonfigurasi = lat !== null && lng !== null && Number(radius) > 0;

  return (
    <div className="space-y-4">
      <div className="card space-y-5">
        <div>
          <h2 className="font-semibold text-ink">Fitur Presensi</h2>
          <p className="text-sm text-ink3">
            Pilih fitur yang dipakai satpam saat presensi.
          </p>
        </div>
        <Toggle
          label="Foto selfie (kamera)"
          deskripsi={
            kamera
              ? "Aktif — satpam wajib selfie sebelum presensi (jika device punya kamera)."
              : "Mati — presensi tanpa foto sama sekali."
          }
          on={kamera}
          onChange={setKamera}
        />
        <Toggle
          label="Lokasi GPS"
          deskripsi={
            gps
              ? "Aktif — lokasi dicek saat presensi, berlaku geofence jika lokasi kantor sudah diatur."
              : "Mati — presensi tanpa lokasi, geofence tidak berlaku."
          }
          on={gps}
          onChange={setGps}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="card overflow-hidden !p-2">
        <div ref={containerRef} className="h-[380px] w-full rounded-xl" />
        <p className="px-2 py-2 text-xs text-ink3">
          Klik pada peta untuk menentukan lokasi kantor.
        </p>
      </div>

      <form onSubmit={simpan} className="card space-y-4">
        <div>
          <label className="label">Latitude</label>
          <input
            className="input font-mono"
            value={lat ?? ""}
            onChange={(e) =>
              setLat(e.target.value === "" ? null : Number(e.target.value))
            }
            placeholder="-6.200000"
          />
        </div>
        <div>
          <label className="label">Longitude</label>
          <input
            className="input font-mono"
            value={lng ?? ""}
            onChange={(e) =>
              setLng(e.target.value === "" ? null : Number(e.target.value))
            }
            placeholder="106.800000"
          />
        </div>
        <div>
          <label className="label">Radius area (meter)</label>
          <input
            className="input"
            type="number"
            min={0}
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </div>

        <div className="rounded-xl bg-sunken p-3 text-sm">
          {!gps ? (
            <p className="text-warn">
              GPS sedang dimatikan — presensi tanpa lokasi dan geofence tidak
              berlaku.
            </p>
          ) : terkonfigurasi ? (
            <>
              <p className="text-ok">Validasi GPS aktif.</p>
              <p className="mt-1 text-ink3">
                Presensi hanya diterima dalam radius {radius} m dari lokasi
                kantor.
              </p>
            </>
          ) : (
            <p className="text-warn">
              Validasi GPS belum aktif (lokasi/radius belum diisi). Presensi
              tanpa GPS tetap diterima.
            </p>
          )}
        </div>

        {error && (
          <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
            {error}
          </p>
        )}
        {ok && (
          <p className="rounded-lg bg-ok/15 px-3 py-2 text-sm text-ok">
            {ok}
          </p>
        )}

        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Menyimpan..." : "Simpan Pengaturan"}
        </button>
      </form>
      </div>
    </div>
  );
}

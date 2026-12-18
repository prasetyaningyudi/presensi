import db from "./db";

export type Fitur = {
  kamera: boolean;
  gps: boolean;
};

function readBool(key: string, defaultValue: boolean): boolean {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  if (!row || row.value === "") return defaultValue;
  return row.value === "1";
}

export function getFitur(): Fitur {
  return {
    kamera: readBool("use_camera", true),
    gps: readBool("use_gps", true),
  };
}

export function setFitur(fitur: Fitur) {
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    upsert.run("use_camera", fitur.kamera ? "1" : "0");
    upsert.run("use_gps", fitur.gps ? "1" : "0");
  });
  tx();
}

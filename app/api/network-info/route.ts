import os from "os";
import { NextResponse } from "next/server";

function getLocalLanIp(): string | null {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name];
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return null;
}

export async function GET() {
  const ip = getLocalLanIp();
  return NextResponse.json({ ip });
}
